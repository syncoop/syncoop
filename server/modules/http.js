import { RuleError } from '../services/errors.js';
import { getSettings } from './settings.js';
import { reportProblem, reportSuccess } from './state.js';

const TIMEOUT = 60000;
const MAX_BYTES = 40 * 1024 * 1024;
const FULL = 429;

/** The reason given by the provider is shown to the user, who has the account. */
export const refuse = (reason, details = undefined) => Object.assign(new RuleError('mail_provider', 'The provider refused the request: ' + String(reason ?? '?').slice(0, 300)), { details: { reason: String(reason ?? '?').slice(0, 300) }, ...details });

export const isHost = (url, domains, plain = false) => {
  try {
    const { protocol, hostname } = new URL(url);
    return (protocol === 'https:' || (plain && protocol === 'http:')) && domains.some((domain) => hostname === domain || hostname.endsWith('.' + domain));
  } catch {
    return false;
  }
};

/** The answer stops with an error as soon as it is too large. */
function limit(response, max) {
  if (!response.body) {
    return response;
  }
  let size = 0;
  const body = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > max) {
        controller.error(refuse('the answer is too large'));
      } else {
        controller.enqueue(chunk);
      }
    }
  }));
  return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
}

/**
 * How a module talks to its service: only to its own `domains` (a list, or a function of its settings), with a time limit and a size limit.
 * The administrators see when a service does not answer, or refuses the account of the operator (`operator`).
 */
export function createHttp({ id, domains, operator = false, plain = false }) {
  const getDomains = typeof domains === 'function' ? () => domains(getSettings(id)) : () => domains;

  const request = async (url, { timeout = TIMEOUT, max = MAX_BYTES, ...options } = {}) => {
    if (!isHost(url, getDomains(), plain)) {
      throw refuse('unknown address');
    }
    const limits = [AbortSignal.timeout(timeout), options.signal].filter(Boolean);
    const response = await fetch(url, { redirect: 'error', ...options, signal: AbortSignal.any(limits) }).catch(async (error) => {
      await reportProblem(id, 'unreachable');
      // Nobody knows whether the provider received it
      throw Object.assign(new RuleError('mail_unreachable', 'The provider does not answer.'), { cause: error, uncertain: true });
    });
    const { status } = response;
    // The other refusals are about what was sent, or about the account of a customer
    if (status >= 500 || status === FULL || (operator && [401, 403].includes(status))) {
      await reportProblem(id, 'http_' + status);
    } else {
      await reportSuccess(id);
    }
    return limit(response, max);
  };

  return {
    request,
    /** Read a file from an address given by the provider, only if it is one of its own ones. */
    async download(url, { headers = {}, start = '%PDF-', ...options } = {}) {
      const response = await request(url, { headers, ...options });
      if (!response.ok) {
        throw refuse(response.status);
      }
      const content = Buffer.from(await response.arrayBuffer());
      if (content.subarray(0, start.length).toString('latin1') !== start) {
        throw refuse('the file is not the expected one');
      }
      return content;
    }
  };
}
