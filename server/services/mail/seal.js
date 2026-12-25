import { createHash, createPrivateKey, randomBytes, sign, webcrypto, X509Certificate } from 'node:crypto';
import { plainAddPlaceholder } from '@signpdf/placeholder-plain';
import { SignPdf, Signer } from '@signpdf/signpdf';
import * as asn1js from 'asn1js';
import * as pkijs from 'pkijs';
import config from '../../config.js';
import db from '../../db/connection.js';
import { decrypt, encrypt } from './secrets.js';

/**
 * Electronic seal of the proofs: a PDF signature (PAdES), with the time given by a time stamping authority (RFC 3161) when there is one. The
 * certificate comes from the configuration. Otherwise it is made here: the seal still shows any change, but nobody else guarantees who made it.
 */
const SHA256 = '2.16.840.1.101.3.4.2.1';
const RSA_SHA256 = '1.2.840.113549.1.1.11';
const ECDSA_SHA256 = '1.2.840.10045.4.3.2';
const OID = {
  data: '1.2.840.113549.1.7.1', signedData: '1.2.840.113549.1.7.2', contentType: '1.2.840.113549.1.9.3', messageDigest: '1.2.840.113549.1.9.4',
  signingCertificate: '1.2.840.113549.1.9.16.2.47', timeStamp: '1.2.840.113549.1.9.16.2.14',
  commonName: '2.5.4.3', basicConstraints: '2.5.29.19', keyUsage: '2.5.29.15', keyIdentifier: '2.5.29.14'
};
const YEARS = 10;
const RENEWAL_DAYS = 365;
const TIMEOUT = 20000;
const PLACEHOLDER = 32768; // Bytes kept in the PDF for the signature, its certificates and its time stamp

pkijs.setEngine('node', new pkijs.CryptoEngine({ name: 'node', crypto: webcrypto }));

const sha256 = (data) => createHash('sha256').update(data).digest();
const toBuffer = (bytes) => new Uint8Array(bytes).buffer;
const toPems = (text) => text.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) || [];

let loading;

const extension = (extnID, value, critical = false) => new pkijs.Extension({ extnID, critical, extnValue: value.toBER(), parsedValue: value });

async function createOwnSeal() {
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) };
  const keys = await webcrypto.subtle.generateKey(algorithm, true, ['sign', 'verify']);
  const certificate = new pkijs.Certificate();
  certificate.version = 2;
  const serial = randomBytes(16);
  serial[0] = (serial[0] & 0x7f) | 0x01; // Positive, without useless zero
  certificate.serialNumber = new asn1js.Integer({ valueHex: toBuffer(serial) });
  for (const name of [certificate.issuer, certificate.subject]) {
    name.typesAndValues.push(new pkijs.AttributeTypeAndValue({ type: OID.commonName, value: new asn1js.Utf8String({ value: config.seal.name }) }));
  }
  const now = new Date(Math.floor(Date.now() / 1000) * 1000);
  certificate.notBefore.value = now;
  certificate.notAfter.value = new Date(now.getTime() + YEARS * 365 * 86400000);
  await certificate.subjectPublicKeyInfo.importKey(keys.publicKey);
  certificate.extensions = [
    extension(OID.basicConstraints, new asn1js.Sequence({ value: [] }), true),
    // digitalSignature and nonRepudiation
    extension(OID.keyUsage, new asn1js.BitString({ valueHex: new Uint8Array([0xc0]).buffer, unusedBits: 6 }), true),
    extension(OID.keyIdentifier, new asn1js.OctetString({ valueHex: await webcrypto.subtle.digest('SHA-1', certificate.subjectPublicKeyInfo.subjectPublicKey.valueBlock.valueHexView) }))
  ];
  await certificate.sign(keys.privateKey, 'SHA-256');
  const toPem = (bytes, type) => '-----BEGIN ' + type + '-----\n' + Buffer.from(bytes).toString('base64').match(/.{1,64}/g).join('\n') + '\n-----END ' + type + '-----';
  return { key: toPem(await webcrypto.subtle.exportKey('pkcs8', keys.privateKey), 'PRIVATE KEY'), certificate: toPem(certificate.toSchema(true).toBER(), 'CERTIFICATE') };
}

const prepare = ({ key, certificate }, own) => {
  const chain = toPems(certificate);
  const [first] = chain.map((pem) => new X509Certificate(pem));
  const privateKey = createPrivateKey(key);
  if (!first?.checkPrivateKey(privateKey)) {
    throw new Error('SEAL_KEY is not the key of the first certificate of SEAL_CERTIFICATE.');
  }
  return { own, key: privateKey, chain, pem: chain[0], fingerprint: sha256(first.raw).toString('hex'), subject: first.subject, issuer: first.issuer, validto: new Date(first.validTo) };
};

async function load() {
  if (config.seal.key && config.seal.certificate) {
    return prepare(config.seal, false);
  }
  const seals = db.get('seals');
  // The previous ones stay, to check the older proofs
  const [last] = await seals.find({}, { sort: { created: -1 }, limit: 1 });
  const known = last && decrypt(last.key);
  // When SECRETS_KEY or TOKEN_SECRET changed, its key cannot be read anymore: a new one is made
  if (known && last.validto > new Date(Date.now() + RENEWAL_DAYS * 86400000)) {
    return prepare({ key: known, certificate: last.certificate }, true);
  }
  const created = await createOwnSeal();
  const seal = prepare(created, true);
  // Two processes can create it together: only one is kept
  const number = (last?.number ?? 0) + 1;
  await seals.createIndex({ number: 1 }, { unique: true });
  const values = { number, key: encrypt(created.key), certificate: created.certificate, fingerprint: seal.fingerprint, validto: seal.validto, created: new Date() };
  const { inserted } = await seals.insertIfMissing({ number }, values).catch(() => ({ inserted: 0 }));
  return inserted ? seal : load();
}

/** Key and certificates of the seal. */
export function getSeal() {
  if (!loading) {
    loading = load().catch((error) => {
      loading = undefined;
      throw error;
    });
  }
  return loading;
}

/** Certificates used until now, for those who check a proof. */
export async function getCertificates() {
  const seal = await getSeal();
  const previous = await db.get('seals').find({}, { sort: { created: -1 } });
  const list = [{ fingerprint: seal.fingerprint, certificate: seal.chain.join('\n'), validto: seal.validto }, ...previous.map(({ fingerprint, certificate, validto }) => ({ fingerprint, certificate, validto }))];
  return { own: seal.own, subject: seal.subject, issuer: seal.issuer, timestamp: !!config.seal.timestampUrl, certificates: list.filter(({ fingerprint }, index) => list.findIndex((item) => item.fingerprint === fingerprint) === index) };
}

const readCertificate = (pem) => pkijs.Certificate.fromBER(toBuffer(new X509Certificate(pem).raw));
const attribute = (type, values) => new pkijs.Attribute({ type, values });

/** Ask the authority for the time. Only a hash is sent. The answer must be about this hash, and signed. */
async function getTimeStamp(content) {
  const hash = sha256(content);
  const nonce = randomBytes(8);
  nonce[0] = (nonce[0] & 0x7f) | 0x01; // Positive, without useless zero
  const request = new pkijs.TimeStampReq({
    version: 1, certReq: true, nonce: new asn1js.Integer({ valueHex: toBuffer(nonce) }),
    messageImprint: new pkijs.MessageImprint({ hashAlgorithm: new pkijs.AlgorithmIdentifier({ algorithmId: SHA256, algorithmParams: new asn1js.Null() }), hashedMessage: new asn1js.OctetString({ valueHex: toBuffer(hash) }) })
  });
  const response = await fetch(config.seal.timestampUrl, {
    method: 'POST', headers: { 'Content-Type': 'application/timestamp-query' }, body: Buffer.from(request.toSchema().toBER()), signal: AbortSignal.timeout(TIMEOUT)
  });
  if (!response.ok) {
    throw new Error('The time stamping authority answered ' + response.status + '.');
  }
  const { status, timeStampToken: token } = pkijs.TimeStampResp.fromBER(await response.arrayBuffer());
  if (![0, 1].includes(status.status) || !token) {
    throw new Error('The time stamping authority refused the request.');
  }
  const signed = new pkijs.SignedData({ schema: token.content });
  const info = pkijs.TSTInfo.fromBER(signed.encapContentInfo.eContent.getValue());
  if (!hash.equals(Buffer.from(info.messageImprint.hashedMessage.getValue())) || !info.nonce || !nonce.equals(Buffer.from(info.nonce.valueBlock.valueHexView))) {
    throw new Error('The time stamp is not the one of this proof.');
  }
  if (!await signed.verify({ signer: 0, data: toBuffer(content), checkChain: false }).catch(() => false)) {
    throw new Error('The signature of the time stamp is not valid.');
  }
  return { token, date: info.genTime };
}

class CadesSigner extends Signer {
  constructor(seal) {
    super();
    this.seal = seal;
  }

  async sign(content) {
    const certificates = this.seal.chain.map(readCertificate);
    const [certificate] = certificates;
    const isRsa = this.seal.key.asymmetricKeyType === 'rsa';
    const signedAttrs = new pkijs.SignedAndUnsignedAttributes({
      type: 0,
      attributes: [
        attribute(OID.contentType, [new asn1js.ObjectIdentifier({ value: OID.data })]),
        attribute(OID.messageDigest, [new asn1js.OctetString({ valueHex: toBuffer(sha256(content)) })]),
        // The certificate itself is signed, so it cannot be replaced by another one with the same key
        attribute(OID.signingCertificate, [new asn1js.Sequence({ value: [new asn1js.Sequence({ value: [new asn1js.Sequence({ value: [new asn1js.OctetString({ valueHex: toBuffer(Buffer.from(this.seal.fingerprint, 'hex')) })] })] })] })])
      ]
    });
    const signerInfo = new pkijs.SignerInfo({
      version: 1,
      sid: new pkijs.IssuerAndSerialNumber({ issuer: certificate.issuer, serialNumber: certificate.serialNumber }),
      digestAlgorithm: new pkijs.AlgorithmIdentifier({ algorithmId: SHA256, algorithmParams: new asn1js.Null() }),
      signatureAlgorithm: new pkijs.AlgorithmIdentifier(isRsa ? { algorithmId: RSA_SHA256, algorithmParams: new asn1js.Null() } : { algorithmId: ECDSA_SHA256 }),
      signedAttrs
    });
    // What is signed is the set of attributes itself, in its canonical order
    const encoded = signedAttrs.attributes.map((item) => Buffer.from(item.toSchema().toBER())).sort(Buffer.compare);
    signedAttrs.attributes = encoded.map((bytes) => new pkijs.Attribute({ schema: asn1js.fromBER(toBuffer(bytes)).result }));
    const set = Buffer.from(new asn1js.Set({ value: encoded.map((bytes) => asn1js.fromBER(toBuffer(bytes)).result) }).toBER());
    signedAttrs.encodedValue = toBuffer(set);
    const signature = sign('sha256', set, this.seal.key);
    signerInfo.signature = new asn1js.OctetString({ valueHex: toBuffer(signature) });
    if (config.seal.timestampUrl) {
      const { token, date } = await getTimeStamp(signature);
      this.date = date;
      signerInfo.unsignedAttrs = new pkijs.SignedAndUnsignedAttributes({ type: 1, attributes: [attribute(OID.timeStamp, [token.toSchema()])] });
    }
    const data = new pkijs.SignedData({
      version: 1, digestAlgorithms: [new pkijs.AlgorithmIdentifier({ algorithmId: SHA256, algorithmParams: new asn1js.Null() })],
      encapContentInfo: new pkijs.EncapsulatedContentInfo({ eContentType: OID.data }), certificates, signerInfos: [signerInfo]
    });
    return Buffer.from(new pkijs.ContentInfo({ contentType: OID.signedData, content: data.toSchema(true) }).toSchema().toBER());
  }
}

/** Seal a PDF. Returns it with the time given by the authority, if any. */
export async function sealPDF(pdf, reason) {
  const seal = await getSeal();
  const signer = new CadesSigner(seal);
  const prepared = plainAddPlaceholder({
    pdfBuffer: Buffer.from(pdf), reason, contactInfo: '', name: config.seal.name, location: '', signatureLength: PLACEHOLDER, subFilter: 'ETSI.CAdES.detached'
  });
  const content = await new SignPdf().sign(prepared, signer);
  return { content, date: signer.date };
}

/** Check the seal of a PDF: its content did not change, and the certificate is one of ours. */
export async function checkSeal(pdf) {
  const text = pdf.toString('latin1');
  const range = [...text.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g)].at(-1)?.slice(1).map(Number);
  if (!range || range[0] !== 0 || range[2] + range[3] !== pdf.length) {
    return false;
  }
  try {
    const content = Buffer.concat([pdf.subarray(0, range[1]), pdf.subarray(range[2])]);
    const der = Buffer.from(text.slice(range[1] + 1, range[2] - 1), 'hex');
    const { content: schema } = pkijs.ContentInfo.fromBER(toBuffer(der));
    const signed = new pkijs.SignedData({ schema });
    const own = (await getCertificates()).certificates.map(({ fingerprint }) => fingerprint);
    const known = own.includes(sha256(Buffer.from(signed.certificates[0].toSchema().toBER())).toString('hex'));
    return known && await signed.verify({ signer: 0, data: toBuffer(content), checkChain: false });
  } catch {
    return false;
  }
}
