import { randomBytes, createHash } from 'node:crypto';
import db from '../db/connection.js';
import config from '../config.js';
import { createHttp } from '../modules/http.js';
import { getSettings } from '../modules/settings.js';
import { ensure } from './agencyRules.js';
import { Connectors } from './connectors.js';
import { changeProvider, configuration } from './agency.js';

const states = db.get('agencyauth');
states.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
const digest = value => createHash('sha256').update(value).digest('hex');
const scopes = {
  facebook: 'pages_show_list,pages_read_engagement,pages_manage_posts',
  instagram: 'pages_show_list,pages_read_engagement,instagram_basic,instagram_content_publish',
  linkedin: 'r_organization_social w_organization_social rw_organization_admin'
};

export async function socialLogin(ctx, body, { provider }) {
  ensure(body && ctx.owner && ctx.write && Object.hasOwn(scopes, provider) && (await configuration(ctx)).activities.includes('letting'));
  await ctx.container.get('module').check('listingfeed', provider);
  const { client, secret } = getSettings(provider);
  ensure(client && secret);
  const linked = provider === 'linkedin';
  const binding = { provider, client, actor: ctx.actor, hoa: ctx.hoa._id };
  const redirect = config.websiteRoot + '/social-return';
  if (!body.state) {
    ensure(typeof body.account === 'string' && /^[0-9]{1,32}$/.test(body.account));
    const state = randomBytes(32).toString('hex');
    await states.insert({ ...binding, state: digest(state), account: body.account, expires: new Date(Date.now() + 600000) });
    const url = linked ? 'https://www.linkedin.com/oauth/v2/authorization' : 'https://www.facebook.com/v25.0/dialog/oauth';
    return { url: url + '?' + new URLSearchParams({ client_id: client, redirect_uri: redirect, state, scope: scopes[provider], response_type: 'code' }) };
  }
  ensure(typeof body.state === 'string' && /^[a-f0-9]{64}$/.test(body.state) && typeof body.code === 'string' && body.code.length <= 4096);
  const match = await states.findOne({ ...binding, state: digest(body.state), expires: { $gt: new Date() } });
  ensure(match && (await states.remove({ _id: match._id })).deleted === 1);
  const { account } = match;
  const host = linked ? 'www.linkedin.com' : 'graph.facebook.com';
  const http = createHttp({ id: provider, domains: [host] });
  const api = async (path, options) => {
    const response = await http.request('https://' + host + path, { ...options, max: 512000, timeout: 20000 });
    ensure(response.ok);
    return response.json();
  };
  const params = new URLSearchParams({ client_id: client, client_secret: secret, redirect_uri: redirect, code: body.code, grant_type: 'authorization_code' });
  const access = await api(linked ? '/oauth/v2/accessToken' : '/v25.0/oauth/access_token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: params.toString()
  });
  let token = access.access_token;
  ensure(typeof token === 'string' && token);
  if (!linked) {
    const fields = provider === 'facebook' ? 'id,access_token' : 'id,instagram_business_account';
    const result = await api('/v25.0/me/accounts?limit=100&fields=' + fields, { headers: { Authorization: 'Bearer ' + token } });
    ensure(Array.isArray(result.data));
    if (provider === 'facebook') token = result.data.find(page => page.id === account)?.access_token;
    else ensure(result.data.some(page => page.instagram_business_account?.id === account));
  }
  ensure(typeof token === 'string' && token && token.length <= 4096);
  return changeProvider(ctx, 'listingfeed', provider, () => new Connectors('listingfeed', ctx.container).save(binding.hoa, provider, { account, token }));
}
