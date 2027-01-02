import { createHash } from 'node:crypto';
import { refuse } from '../http.js';

// DD 2.1 Property subset. Only map the approved public feed, never raw agency records.
function property(item, rent, office, details) {
  const { price, reference, title, description } = item;
  const amount = rent ? price?.monthlyRentCents : price?.salePriceCents;
  if (item.transaction !== (rent ? 'rent' : 'sale') || !reference || price?.currency !== 'EUR' ||
    !Number.isSafeInteger(amount) || amount <= 0 || (rent ? 'salePriceCents' in price : 'monthlyRentCents' in price)) {
    throw refuse('Incompatible RESO transaction');
  }
  const { city, postalCode } = rent ? item.location : item;
  const { areaM2, rooms } = rent ? item.property : item;
  const photos = rent ? item.property.photos || (item.property.photo ? [item.property.photo] : []) : [];
  const Media = photos.map((MediaURL, index) => ({
    MediaKey: reference + '-' + index, MediaURL, MediaCategory: 'Photo', Order: index + 1,
    ResourceName: 'Property', ResourceRecordKey: reference
  }));
  const member = details?.member;
  const agent = member && {
    MemberKey: createHash('sha256').update(office.OfficeKey + ':' + member).digest('hex').slice(0, 24),
    MemberFullName: member, OfficeKey: office.OfficeKey
  };
  const OpenHouse = details?.end && Date.parse(details.end) > Date.now() ? [{
    OpenHouseKey: reference + '-' + Date.parse(details.start), ListingKey: reference,
    OpenHouseDate: details.start.slice(0, 10), OpenHouseStartTime: new Date(details.start).toISOString(),
    OpenHouseEndTime: new Date(details.end).toISOString(), OpenHouseType: 'Public', OpenHouseStatus: 'Active'
  }] : [];
  return {
    PhotosCount: photos.length, Media, OpenHouse,
    ...(office && { ListOffice: office, ListOfficeKey: office.OfficeKey, ListOfficeName: office.OfficeName }),
    ...(agent && { ListAgent: agent, ListAgentKey: agent.MemberKey, ListAgentFullName: member }),
    ListingKey: reference, ListingId: reference, StandardStatus: 'Active',
    PropertyType: rent ? 'Residential Lease' : 'Residential',
    City: city, PostalCode: postalCode, Country: 'FR',
    LivingArea: areaM2, LivingAreaUnits: 'Square Meters', RoomsTotal: rooms,
    PublicRemarks: [title, description].filter(Boolean).join(' — '), SyncoopCurrency: 'EUR',
    ...(rent ? {
      SyncoopMonthlyRent: amount / 100, SyncoopMonthlyCharges: price.chargesCents / 100,
      SyncoopMonthlyRentExcludingCharges: price.monthlyRentExcludingChargesCents / 100,
      SyncoopFees: price.feesCents / 100, SyncoopPhotoUrls: photos
    } : { ListPrice: amount / 100, SyncoopCommission: price.commissionCents / 100, SyncoopCommissionPayer: price.payer })
  };
}

export default {
  id: 'reso', name: 'RESO · Property JSON (DD 2.1)', kind: 'listingformat',
  website: 'https://dd.reso.org/DD2.1/Property/', domains: () => [], data: [], isDefault: () => false,
  convert(source, transaction, office, details = new Map()) {
    const rent = transaction === 'rent';
    const items = rent ? source.listings : source.sales;
    if ((!rent && transaction !== 'sale') || !Array.isArray(items) || (rent ? source.sales : source.listings)) throw refuse('Invalid feed');
    return { '@reso.context': 'urn:reso:metadata:2.1:resource:property',
      value: items.map(item => property(item, rent, office, details.get(item.reference))) };
  }
};
