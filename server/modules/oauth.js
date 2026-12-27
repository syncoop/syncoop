import config from '../config.js';
import { RuleError } from '../services/errors.js';
import { getSettings } from './settings.js';
import { reportProblem } from './state.js';

const REDIRECT = '/drive/callback';
const ENDED = ['invalid_grant', 'interaction_required', 'consent_required', 'login_required'];
const OPERATOR = ['invalid_client', 'unauthorized_client'];

/** `whole` is set when the next files would fail too. */
export const fail = (code, reason, whole = true) => Object.assign(new RuleError(code, 'The drive answered: ' + reason), { details: { reason: String(reason).slice(0, 300) }, whole });

/** Fields of the application that the administrator creates at the service. */
export const APPLICATION = [{ key: 'client' }, { key: 'secret', secret: true, boundTo: 'client' }];

/**
 * Access given by a user on the page of a service, without any password here (OAuth 2.0, with PKCE). `http` is the one of the module, `scope` the only
 * access which is asked, and `parameters` what the page of the service needs besides.
 */
export function createAccess({ id, http, authorize, token, scope, scopes = scope, parameters }) {
  const ask = async (values, { client, secret } = getSettings(id)) => {
    const response = await http.request(token, {
      method: 'POST', max: 100000, headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: client, client_secret: secret, ...values }).toString()
    }).catch((error) => {
      throw Object.assign(fail('drive_unreachable', error.message), { cause: error });
    });
    return { status: response.status, answer: await response.json().catch(() => ({})) };
  };

  /** `ended` is the code of the error when the access is over. */
  const getTokens = async (values, ended) => {
    const { status, answer } = await ask(values);
    if (status === 200 && answer.access_token) {
      return answer;
    }
    if (OPERATOR.includes(answer.error)) {
      // Only the administrator can repair it
      await reportProblem(id, 'http_401');
      throw fail('drive_service', answer.error);
    }
    throw fail(ENDED.includes(answer.error) ? ended : 'drive_failed', answer.error || status);
  };

  return {
    /** To be copied by the administrator in the application, at the service. */
    redirect: config.websiteRoot + REDIRECT,
    connect: ({ state, challenge }) => authorize + '?' + new URLSearchParams({
      client_id: getSettings(id).client, redirect_uri: config.websiteRoot + REDIRECT, response_type: 'code', scope: scopes, state, code_challenge: challenge, code_challenge_method: 'S256', ...parameters
    }),
    /** With the code that the service gave to the user. */
    async exchange(code, verifier) {
      const answer = await getTokens({ grant_type: 'authorization_code', code, redirect_uri: config.websiteRoot + REDIRECT, code_verifier: verifier }, 'drive_state');
      // The user can refuse a part of what is asked
      if (!answer.refresh_token || (answer.scope && !answer.scope.toLowerCase().includes(scope.toLowerCase()))) {
        throw fail('drive_consent', 'access not given');
      }
      return { refresh: answer.refresh_token, access: answer.access_token };
    },
    /** Requests with the access of a user. `renewed` gets the credentials when the service replaces them. */
    open(credentials, renewed = async () => {}) {
      let { refresh, access } = credentials;
      const renew = async () => {
        const answer = await getTokens({ grant_type: 'refresh_token', refresh_token: refresh }, 'drive_ended');
        access = answer.access_token;
        if (answer.refresh_token && answer.refresh_token !== refresh) {
          const previous = refresh;
          refresh = answer.refresh_token;
          await renewed(previous, { ...credentials, refresh });
        }
      };
      const call = async (method, url, { json, body, headers } = {}) => {
        const send = () => http.request(url, {
          method, headers: { Authorization: 'Bearer ' + access, ...(json && { 'Content-Type': 'application/json; charset=UTF-8' }), ...headers }, ...((json || body) && { body: json ? JSON.stringify(json) : body })
        }).catch((error) => {
          throw Object.assign(fail('drive_unreachable', error.message), { cause: error });
        });
        if (!access) {
          await renew();
        }
        let response = await send();
        if (response.status === 401) {
          await renew();
          response = await send();
        }
        return response;
      };
      return Object.assign(call, { keep: renew });
    },
    /** A code which does not exist is enough to know whether the service accepts the application. */
    async checkSettings(settings) {
      const { answer } = await ask({ grant_type: 'authorization_code', code: 'none', redirect_uri: config.websiteRoot + REDIRECT, code_verifier: 'none' }, settings);
      if (OPERATOR.includes(answer.error)) {
        throw Object.assign(new RuleError('module_refused', 'The service refused the application.'), { details: { reason: answer.error } });
      }
    }
  };
}
