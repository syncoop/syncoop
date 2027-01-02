/** OAuth requests to external authorization servers. The caller supplies its restricted HTTP transport. */
export function authorizationUrl(endpoint, { client, redirect, state, scope, challenge, parameters }) {
  return endpoint + '?' + new URLSearchParams({
    client_id: client, ...(redirect && { redirect_uri: redirect }), response_type: 'code', ...(scope && { scope }), state,
    ...(challenge && { code_challenge: challenge, code_challenge_method: 'S256' }), ...parameters
  });
}

export const authorizationCode = (code, redirect, verifier) => ({
  grant_type: 'authorization_code', code, redirect_uri: redirect, ...(verifier && { code_verifier: verifier })
});

export const basicAuth = ({ client, secret }) => 'Basic ' + Buffer.from(client + ':' + secret).toString('base64');

export function tokenRequest({ client, secret }, values, { basic = false, headers, max } = {}) {
  const credentials = basic ? {} : { client_id: client, client_secret: secret };
  return {
    method: 'POST', ...(max && { max }),
    headers: {
      Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded',
      ...(basic && { Authorization: basicAuth({ client, secret }) }), ...headers
    },
    body: new URLSearchParams({ ...credentials, ...values }).toString()
  };
}

export const clientCredentials = (settings, options = {}) =>
  tokenRequest(settings, { grant_type: 'client_credentials', ...(options.scope && { scope: options.scope }) }, options);

/** One cache per provider. A different endpoint or credentials always triggers a new request. */
export function cachedCredentials(request, options, failure) {
  let token;
  const get = async (url, settings) => {
    const key = JSON.stringify([settings.client, settings.secret, url]);
    if (token?.key === key && token.until > Date.now()) return token.value;
    const response = await request(url, clientCredentials(settings, { ...options, max: 100000 }));
    const answer = await response.json().catch(() => ({}));
    if (!response.ok || !answer.access_token) throw failure(answer.error_description || answer.error || response.status, response.status);
    token = { key, value: answer.access_token, until: Date.now() + (Number(answer.expires_in) || 3600) * 1000 - 60000 };
    return token.value;
  };
  get.clear = () => { token = undefined; };
  return get;
}
