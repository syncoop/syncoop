import { XMLParser } from 'fast-xml-parser';
import { extractAttachments } from 'unpdf';
import { cleanFields } from './fields.js';

const CREDITS = ['381', '396', '261', '502', '503'];
const list = (value) => (value === undefined || value === '' ? [] : [value].flat());
const text = (value) => {
  const [first] = list(value);
  const content = typeof first === 'object' ? first?.['#text'] : first;
  return content === undefined ? undefined : String(content).trim();
};
const number = (value) => (text(value) ? Number(text(value)) : undefined);
/** 20261225, or 2026-12-25 */
const toDate = (value) => {
  const digits = text(value)?.slice(0, 10).replaceAll('-', '');
  return /^\d{8}$/.test(digits) ? new Date(digits.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')) : undefined;
};

/** Cross Industry Invoice: Factur-X, ZUGFeRD */
function readCII({ ExchangedDocument: document, SupplyChainTradeTransaction: { ApplicableHeaderTradeAgreement: agreement, ApplicableHeaderTradeSettlement: settlement } }) {
  const seller = agreement.SellerTradeParty;
  const amounts = list(settlement.SpecifiedTradeSettlementHeaderMonetarySummation)[0];
  return {
    supplier: text(seller.Name), siren: text(seller.SpecifiedLegalOrganization?.ID), number: text(document.ID), date: toDate(document.IssueDateTime?.DateTimeString), credit: CREDITS.includes(text(document.TypeCode)),
    duedate: toDate(list(settlement.SpecifiedTradePaymentTerms)[0]?.DueDateDateTime?.DateTimeString), currency: text(settlement.InvoiceCurrencyCode),
    total: number(amounts.GrandTotalAmount), vat: number(amounts.TaxTotalAmount), iban: list(settlement.SpecifiedTradeSettlementPaymentMeans).map((means) => text(means.PayeePartyCreditorFinancialAccount?.IBANID)).find(Boolean)
  };
}

/** Universal Business Language */
function readUBL(invoice, credit) {
  const party = invoice.AccountingSupplierParty.Party;
  const legal = list(party.PartyLegalEntity)[0];
  return {
    supplier: text(legal?.RegistrationName) || text(party.PartyName?.Name), siren: text(legal?.CompanyID), number: text(invoice.ID), date: toDate(invoice.IssueDate), duedate: toDate(invoice.DueDate),
    credit: credit || CREDITS.includes(text(invoice.InvoiceTypeCode)), currency: text(invoice.DocumentCurrencyCode), total: number(invoice.LegalMonetaryTotal.TaxInclusiveAmount), vat: number(list(invoice.TaxTotal)[0]?.TaxAmount),
    iban: list(invoice.PaymentMeans).map((means) => text(means.PayeeFinancialAccount?.ID)).find(Boolean)
  };
}

export function readXML(content, own = {}) {
  const root = new XMLParser({ removeNSPrefix: true, ignoreAttributes: false, parseTagValue: false, processEntities: { enabled: true, maxTotalExpansions: 10000 } }).parse(content);
  if (root.CrossIndustryInvoice) {
    return cleanFields(readCII(root.CrossIndustryInvoice), own);
  }
  const invoice = root.Invoice || root.CreditNote;
  return invoice ? cleanFields(readUBL(invoice, !!root.CreditNote), own) : undefined;
}

/** The data that an electronic invoice carries in its PDF, or undefined. */
export async function readElectronic(pdf, own) {
  for (const { filename, data } of await extractAttachments(pdf)) {
    if (/\.xml$/i.test(filename)) {
      try {
        const fields = readXML(Buffer.from(data).toString('utf8'), own);
        if (fields?.total || fields?.currency) {
          return fields;
        }
      } catch {
        // Something else, or not complete: the page is read
      }
    }
  }
  return undefined;
}
