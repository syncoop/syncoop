import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { AFRelationship, PDFDocument, PDFHexString, PDFName, PDFString } from '@cantoo/pdf-lib';
import pug from 'pug';
import { NOTES, buildInvoice, getAmounts, getVatNumber } from './cii.js';
import { createProfile } from './icc.js';

/**
 * Invoice as a Factur-X file: a PDF that everybody can read, with the electronic invoice of `cii.js` inside. The file follows PDF/A-3, as the
 * standard asks: it says which colours it uses, and describes itself in XMP.
 */
const FILE = 'factur-x.xml'; // Name given by the standard
const NAME = 'Syncoop';
const render = pug.compileFile(fileURLToPath(new URL('../../emails/invoice.pug', import.meta.url)));

const escape = (text) => String(text).replace(/[&<>]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[character]);
const money = (value) => new Intl.NumberFormat('fr', { style: 'currency', currency: 'EUR' }).format(value);
const formatDay = (date) => new Intl.DateTimeFormat('fr', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date));

/** Always in French, for the French platforms: the amounts are the ones of the electronic invoice. */
export function renderInvoice(invoice) {
  return render({ ...invoice, ...getAmounts(invoice), notes: invoice.buyer.siren ? Object.values(NOTES) : [], vatnumber: getVatNumber(invoice.seller.siren), money, formatDay });
}

const getMetadata = ({ title, author, date }) => `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"><pdfaid:part>3</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance></rdf:Description>
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escape(title)}</rdf:li></rdf:Alt></dc:title><dc:creator><rdf:Seq><rdf:li>${escape(author)}</rdf:li></rdf:Seq></dc:creator></rdf:Description>
<rdf:Description rdf:about="" xmlns:pdf="http://ns.adobe.com/pdf/1.3/"><pdf:Producer>${NAME}</pdf:Producer></rdf:Description>
<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/"><xmp:CreatorTool>${NAME}</xmp:CreatorTool><xmp:CreateDate>${date}</xmp:CreateDate><xmp:ModifyDate>${date}</xmp:ModifyDate></rdf:Description>
<rdf:Description rdf:about="" xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/" xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#" xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#"><pdfaExtension:schemas><rdf:Bag><rdf:li rdf:parseType="Resource"><pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema><pdfaSchema:namespaceURI>urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#</pdfaSchema:namespaceURI><pdfaSchema:prefix>fx</pdfaSchema:prefix><pdfaSchema:property><rdf:Seq>
${[['DocumentFileName', 'Name of the embedded XML invoice file'], ['DocumentType', 'INVOICE'], ['Version', 'Version of the Factur-X XML schema'], ['ConformanceLevel', 'Conformance level of the embedded Factur-X data']].map(([name, text]) => `<rdf:li rdf:parseType="Resource"><pdfaProperty:name>${name}</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>${text}</pdfaProperty:description></rdf:li>`).join('\n')}
</rdf:Seq></pdfaSchema:property></rdf:li></rdf:Bag></pdfaExtension:schemas></rdf:Description>
<rdf:Description rdf:about="" xmlns:fx="urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#"><fx:DocumentType>INVOICE</fx:DocumentType><fx:DocumentFileName>${FILE}</fx:DocumentFileName><fx:Version>1.0</fx:Version><fx:ConformanceLevel>EN 16931</fx:ConformanceLevel></rdf:Description>
</rdf:RDF></x:xmpmeta>
<?xpacket end="w"?>`;

/** Put the electronic invoice in the PDF printed by the browser, whose fonts are already inside. */
export async function embedInvoice(pdf, invoice) {
  const document = await PDFDocument.load(pdf, { updateMetadata: false });
  const { catalog, context } = document;
  const now = new Date(Math.floor(Date.now() / 1000) * 1000);
  const title = (getAmounts(invoice).isCredit ? 'Avoir ' : 'Facture ') + invoice.number;
  const author = invoice.seller.name;
  // Both descriptions have to say the same
  document.setTitle(title);
  document.setAuthor(author);
  document.setProducer(NAME);
  document.setCreator(NAME);
  document.setCreationDate(now);
  document.setModificationDate(now);
  catalog.set(PDFName.of('Metadata'), context.register(context.stream(Buffer.from(getMetadata({ title, author, date: now.toISOString().replace('.000Z', 'Z') }), 'utf8'), { Type: 'Metadata', Subtype: 'XML' })));
  catalog.set(PDFName.of('OutputIntents'), context.obj([{
    Type: 'OutputIntent', S: 'GTS_PDFA1', OutputConditionIdentifier: PDFString.of('sRGB'), Info: PDFString.of('sRGB'), DestOutputProfile: context.register(context.stream(createProfile(), { N: 3 }))
  }]));
  await document.attach(Buffer.from(buildInvoice(invoice), 'utf8'), FILE, { mimeType: 'text/xml', description: title, creationDate: now, modificationDate: now, afRelationship: AFRelationship.Alternative });
  const key = PDFHexString.of(randomBytes(16).toString('hex'));
  context.trailerInfo.ID = context.obj([key, key]);
  return Buffer.from(await document.save({ updateFieldAppearances: false }));
}
