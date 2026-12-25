import { InvalidRequestError } from '../../../services/errors.js';

const text = (value) => (typeof value === 'string' ? value : undefined);

/** Filters of the entries of an account, sent as JSON. Only texts: an object would be a query. */
export function parseHistory(value) {
  try {
    const { fromdate, todate, state, type } = JSON.parse(value);
    return { fromdate: text(fromdate), todate: text(todate), state: text(state), type: text(type) };
  } catch {
    throw new InvalidRequestError('The filters are not valid.');
  }
}
