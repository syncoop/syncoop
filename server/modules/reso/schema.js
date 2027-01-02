// The same field lists drive CSDL, discovery, queries and response projection.
const fields = (...names) => Object.fromEntries(names.map(name => [name, 'Edm.String']));
const timestamp = 'Edm.DateTimeOffset';
const money = 'Edm.Decimal';
export const schema = {
  Office: fields('OfficeKey', 'OfficeName'),
  Member: fields('MemberKey', 'MemberFullName', 'OfficeKey'),
  Property: {
    ...fields('ListingKey', 'ListingId', 'StandardStatus', 'PropertyType', 'City', 'PostalCode', 'Country',
      'LivingAreaUnits', 'PublicRemarks', 'ListOfficeKey', 'ListOfficeName', 'ListAgentKey', 'ListAgentFullName',
      'SyncoopCurrency', 'SyncoopCommissionPayer'),
    LivingArea: money, RoomsTotal: 'Edm.Int32', ListPrice: money, PhotosCount: 'Edm.Int32',
    SyncoopMonthlyRent: money, SyncoopMonthlyRentExcludingCharges: money, SyncoopMonthlyCharges: money,
    SyncoopFees: money, SyncoopCommission: money, SyncoopPhotoUrls: 'Collection(Edm.String)'
  },
  Media: { ...fields('MediaKey', 'ResourceName', 'ResourceRecordKey', 'MediaCategory', 'MediaURL'), Order: 'Edm.Int32' },
  OpenHouse: { ...fields('OpenHouseKey', 'ListingKey', 'OpenHouseType', 'OpenHouseStatus'),
    OpenHouseDate: 'Edm.Date', OpenHouseStartTime: timestamp, OpenHouseEndTime: timestamp },
  Field: fields('FieldKey', 'ResourceName', 'FieldName'),
  Lookup: fields('LookupKey', 'LookupName', 'LookupValue', 'StandardLookupValue'),
  EntityEvent: { EntityEventSequence: 'Edm.Int64', ...fields('ResourceName', 'ResourceRecordKey', 'SyncoopAction') }
};
export const resources = Object.keys(schema);
export const keyOf = name => Object.keys(schema[name])[0];
export const tracked = resources.slice(0, resources.indexOf('Field'));
for (const name of tracked) schema[name].ModificationTimestamp = timestamp;

export const relations = {
  Media: ['Media', true], OpenHouse: ['OpenHouse', true], ListOffice: ['Office', false], ListAgent: ['Member', false]
};
const lookups = {
  PropertyType: ['Residential', 'Residential Lease'], StandardStatus: ['Active'], LivingAreaUnits: ['Square Meters'],
  Country: ['FR'], MediaCategory: ['Photo'], OpenHouseStatus: ['Active'], OpenHouseType: ['Public']
};
export const discovery = {
  Field: resources.flatMap(ResourceName => Object.keys(schema[ResourceName]).map(FieldName =>
    ({ FieldKey: ResourceName + '.' + FieldName, ResourceName, FieldName }))),
  Lookup: Object.entries(lookups).flatMap(([LookupName, values]) => values.map(LookupValue =>
    ({ LookupKey: LookupName + '.' + LookupValue, LookupName, LookupValue, StandardLookupValue: LookupValue })))
};

const navigation = Object.entries(relations).map(([key, [name, many]]) =>
  '<NavigationProperty Name="' + key + '" Type="' + (many ? 'Collection(RESO.' + name + ')' : 'RESO.' + name) + '"/>').join('');
const bindings = Object.entries(relations).map(([key, [name]]) =>
  '<NavigationPropertyBinding Path="' + key + '" Target="' + name + '"/>').join('');
export const metadata = '<?xml version="1.0" encoding="UTF-8"?>' +
  '<edmx:Edmx Version="4.0" xmlns:edmx="http://docs.oasis-open.org/odata/ns/edmx"><edmx:DataServices>' +
  '<Schema Namespace="RESO" xmlns="http://docs.oasis-open.org/odata/ns/edm">' +
  resources.map(name => {
    const key = keyOf(name);
    return '<EntityType Name="' + name + '"><Key><PropertyRef Name="' + key + '"/></Key>' +
      Object.entries(schema[name]).map(([field, type]) =>
        '<Property Name="' + field + '" Type="' + type + '"' + (field === key ? ' Nullable="false"' : '') +
        (type === money ? ' Scale="variable"' : '') + '/>').join('') +
      (name === 'Property' ? navigation : '') + '</EntityType>';
  }).join('') +
  '<EntityContainer Name="Container">' + resources.map(name =>
    '<EntitySet Name="' + name + '" EntityType="RESO.' + name + '">' +
    (name === 'Property' ? bindings : '') + '</EntitySet>').join('') +
  '</EntityContainer></Schema></edmx:DataServices></edmx:Edmx>';
