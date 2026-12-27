/** Replace the answers of the providers, and nothing else. Returns the calls, and how to stop. */
export function useProviders(handler) {
  const real = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    const { hostname } = new URL(String(url?.url || url));
    if (['localhost', '127.0.0.1'].includes(hostname)) {
      return real(url, options);
    }
    calls.push({ url: String(url), ...options });
    const { status = 200, body = {}, headers = {} } = await handler(String(url), options) || {};
    return new Response(Buffer.isBuffer(body) ? body : JSON.stringify(body), { status, headers: { 'Content-Type': Buffer.isBuffer(body) ? 'application/pdf' : 'application/json', ...headers } });
  };
  return { calls, stop: () => { globalThis.fetch = real; } };
}
