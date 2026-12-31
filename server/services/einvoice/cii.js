import { XMLBuilder } from 'fast-xml-parser';
import { roundAmount } from '../AccountingService.js';

/**
 * Electronic invoice in the CII syntax of the European standard EN 16931, with what the French platforms ask in addition: registration numbers,
 * electronic addresses, kind of the operation, and the legal notes about the payment.
 */
const PROFILE = 'urn:cen.eu:en16931:2017';
const SIREN = '0002';
const FRENCH_ADDRESS = '0225';
const INVOICE = '380';
const CREDIT_NOTE = '381';
const SERVICES = 'S1';
const TRANSFER = '30';
const VAT_ON_PAYMENT = '72';
export const NOTES = {
  PMT: 'Indemnité forfaitaire pour frais de recouvrement en cas de retard de paiement : 40 €.',
  PMD: 'Pénalités de retard : taux de refinancement de la Banque centrale européenne majoré de 10 points.',
  AAB: 'Pas d\'escompte pour paiement anticipé.'
};

const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
const toMoney = (value) => roundAmount(value).toFixed(2);
const toDate = (date) => ({ 'udt:DateTimeString': { '@format': '102', '#text': new Date(date).toISOString().slice(0, 10).replaceAll('-', '') } });
export const getVatNumber = (siren) => 'FR' + String((12 + 3 * (Number(siren) % 97)) % 97).padStart(2, '0') + siren;

const getParty = ({ name, siren, vat, address = {} }) => ({
  'ram:Name': name,
  'ram:SpecifiedLegalOrganization': { 'ram:ID': { '@schemeID': SIREN, '#text': siren } },
  'ram:PostalTradeAddress': {
    ...(address.postalcode && { 'ram:PostcodeCode': address.postalcode }), ...(address.street && { 'ram:LineOne': address.street }), ...(address.city && { 'ram:CityName': address.city }), 'ram:CountryID': address.country || 'FR'
  },
  'ram:URIUniversalCommunication': { 'ram:URIID': { '@schemeID': FRENCH_ADDRESS, '#text': siren } },
  ...(vat && { 'ram:SpecifiedTaxRegistration': { 'ram:ID': { '@schemeID': 'VA', '#text': vat } } })
});

/** The lines are without the VAT. When their total is negative the document is a credit note, with positive amounts. */
export function getAmounts({ lines, vat }) {
  const isCredit = sum(lines.map(({ amount }) => amount)) < 0;
  const sign = isCredit ? -1 : 1;
  const used = lines.map(({ label, amount }) => ({ label, amount: roundAmount(sign * amount) })).filter(({ amount }) => amount !== 0);
  const net = sum(used.map(({ amount }) => amount));
  const tax = roundAmount(sign * vat);
  return { isCredit, used, net, tax, total: roundAmount(net + tax) };
}

/**
 * @param {object} invoice number, date, duedate, from, to, seller, buyer, lines: [{ label, amount }], rate, vat, iban, bic, preceding: { number, date } of the invoice it corrects
 */
export function buildInvoice({ number, date, duedate, from, to, seller, buyer, lines, rate, vat, iban, bic, preceding }) {
  const { isCredit, used, net, tax, total } = getAmounts({ lines, vat });
  const category = { 'ram:TypeCode': 'VAT', 'ram:CategoryCode': 'S', 'ram:RateApplicablePercent': rate };
  const period = { 'ram:BillingSpecifiedPeriod': { 'ram:StartDateTime': toDate(from), 'ram:EndDateTime': toDate(to) } };
  const document = {
    '?xml': { '@version': '1.0', '@encoding': 'UTF-8' },
    'rsm:CrossIndustryInvoice': {
      '@xmlns:rsm': 'urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100',
      '@xmlns:ram': 'urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100',
      '@xmlns:udt': 'urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100',
      'rsm:ExchangedDocumentContext': {
        'ram:BusinessProcessSpecifiedDocumentContextParameter': { 'ram:ID': SERVICES }, 'ram:GuidelineSpecifiedDocumentContextParameter': { 'ram:ID': PROFILE }
      },
      'rsm:ExchangedDocument': {
        'ram:ID': number, 'ram:TypeCode': isCredit ? CREDIT_NOTE : INVOICE, 'ram:IssueDateTime': toDate(date),
        'ram:IncludedNote': Object.entries(NOTES).map(([code, text]) => ({ 'ram:Content': text, 'ram:SubjectCode': code }))
      },
      'rsm:SupplyChainTradeTransaction': {
        'ram:IncludedSupplyChainTradeLineItem': used.map(({ label, amount }, index) => ({
          'ram:AssociatedDocumentLineDocument': { 'ram:LineID': index + 1 },
          'ram:SpecifiedTradeProduct': { 'ram:Name': label },
          'ram:SpecifiedLineTradeAgreement': { 'ram:NetPriceProductTradePrice': { 'ram:ChargeAmount': toMoney(Math.abs(amount)) } },
          'ram:SpecifiedLineTradeDelivery': { 'ram:BilledQuantity': { '@unitCode': 'C62', '#text': Math.sign(amount) } },
          'ram:SpecifiedLineTradeSettlement': {
            'ram:ApplicableTradeTax': category, 'ram:SpecifiedTradeSettlementLineMonetarySummation': { 'ram:LineTotalAmount': toMoney(amount) }
          }
        })),
        'ram:ApplicableHeaderTradeAgreement': { 'ram:SellerTradeParty': getParty({ ...seller, vat: getVatNumber(seller.siren) }), 'ram:BuyerTradeParty': getParty(buyer) },
        'ram:ApplicableHeaderTradeDelivery': '',
        'ram:ApplicableHeaderTradeSettlement': {
          'ram:PaymentReference': number,
          'ram:InvoiceCurrencyCode': 'EUR',
          'ram:SpecifiedTradeSettlementPaymentMeans': { 'ram:TypeCode': iban ? TRANSFER : '1', ...(iban && { 'ram:PayeePartyCreditorFinancialAccount': { 'ram:IBANID': iban } }), ...(iban && bic && { 'ram:PayeeSpecifiedCreditorFinancialInstitution': { 'ram:BICID': bic } }) },
          'ram:ApplicableTradeTax': {
            'ram:CalculatedAmount': toMoney(tax), 'ram:TypeCode': 'VAT', 'ram:BasisAmount': toMoney(net), 'ram:CategoryCode': 'S', 'ram:DueDateTypeCode': VAT_ON_PAYMENT, 'ram:RateApplicablePercent': rate
          },
          ...period,
          'ram:SpecifiedTradePaymentTerms': { 'ram:DueDateDateTime': toDate(duedate) },
          'ram:SpecifiedTradeSettlementHeaderMonetarySummation': {
            'ram:LineTotalAmount': toMoney(net), 'ram:TaxBasisTotalAmount': toMoney(net), 'ram:TaxTotalAmount': { '@currencyID': 'EUR', '#text': toMoney(tax) }, 'ram:GrandTotalAmount': toMoney(total), 'ram:DuePayableAmount': toMoney(total)
          },
          ...(preceding && { 'ram:InvoiceReferencedDocument': { 'ram:IssuerAssignedID': preceding.number, 'ram:FormattedIssueDateTime': {
            'qdt:DateTimeString': { '@xmlns:qdt': 'urn:un:unece:uncefact:data:standard:QualifiedDataType:100', ...toDate(preceding.date)['udt:DateTimeString'] }
          } } })
        }
      }
    }
  };
  return new XMLBuilder({ ignoreAttributes: false, attributeNamePrefix: '@', format: true, suppressEmptyNode: true }).build(document);
}
