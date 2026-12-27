import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';

const sha = (value) => createHash('sha256').update(value).digest();
const base64 = (value) => Buffer.from(value).toString('base64url');

/** Just enough of CBOR for the answer of a device. */
function encode(value) {
  const head = (type, size) => (size < 24 ? Buffer.from([type << 5 | size]) : (size < 256 ? Buffer.from([type << 5 | 24, size]) : Buffer.from([type << 5 | 25, size >> 8, size & 255])));
  if (typeof value === 'number') {
    return value < 0 ? head(1, -1 - value) : head(0, value);
  }
  if (Buffer.isBuffer(value)) {
    return Buffer.concat([head(2, value.length), value]);
  }
  if (typeof value === 'string') {
    return Buffer.concat([head(3, value.length), Buffer.from(value)]);
  }
  return Buffer.concat([head(5, value.size), ...[...value].flatMap(([key, item]) => [encode(key), encode(item)])]);
}

/** A device with one passkey. `verified` is false when it did not recognise its user. */
export function createDevice({ origin = 'http://localhost:8080', verified = true } = {}) {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { x, y } = publicKey.export({ format: 'jwk' });
  const id = randomBytes(16);
  let counter = 0;
  const getData = (more = Buffer.alloc(0)) => {
    const count = Buffer.alloc(4);
    count.writeUInt32BE(++counter);
    return Buffer.concat([sha('localhost'), Buffer.from([1 | (verified ? 4 : 0) | (more.length > 0 ? 64 : 0)]), count, more]);
  };
  const getClient = (type, challenge) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  const answer = (response) => ({ id: base64(id), rawId: base64(id), type: 'public-key', clientExtensionResults: {}, response });
  return {
    id: base64(id),
    create({ challenge }) {
      const key = encode(new Map([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(x, 'base64url')], [-3, Buffer.from(y, 'base64url')]]));
      const data = getData(Buffer.concat([Buffer.alloc(16), Buffer.from([0, id.length]), id, key]));
      return answer({ clientDataJSON: base64(getClient('webauthn.create', challenge)), attestationObject: base64(encode(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', data]]))), transports: ['internal'] });
    },
    get({ challenge }) {
      const [client, data] = [getClient('webauthn.get', challenge), getData()];
      return answer({ clientDataJSON: base64(client), authenticatorData: base64(data), signature: base64(sign('sha256', Buffer.concat([data, sha(client)]), privateKey)) });
    }
  };
}
