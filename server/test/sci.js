import { api, config, createUser } from './helpers.js';

// Always complete, whatever the day the tests run
export const YEAR = new Date().getUTCFullYear() - 1;
export const NEXT = YEAR + 1;

/** An SCI since the first day of the previous year, owned at 60% and 40%. */
export async function createSCI({ regime = 'ir', company = {}, admin, hoa, language = undefined, firstYear = YEAR } = {}) {
  admin = admin || await createUser({ admin: true });
  hoa = hoa || (await api('POST', '/hoa', { token: admin.token, body: { name: 'My company', language, address: { street: '1 rue du Test', city: 'Strasbourg', postalcode: '67000', country: 'FR' }, processing: config.legal.processing } })).data;
  const associate = await createUser();
  const created = await api('POST', '/hoa/' + hoa._id + '/sci', {
    token: admin.token,
    body: {
      name: 'SCI Test', company: { regime, capital: 1000, siren: '123456789', ...company }, exercise: { fromdate: firstYear + '-01-01' },
      associates: [{ email: associate.email, shares: 60 }, { firstname: 'Gus', lastname: 'Guest', email: '', shares: 40 }]
    }
  });
  if (created.status !== 200) throw new Error(JSON.stringify(created.data));
  const base = '/condominium/' + created.data._id;
  const call = (token) => async (method, path, body) => api(method, base + '/sci' + path, { token, body });
  const f = call(admin.token);
  const associates = (await f('GET', '/associates')).data;
  const property = (await f('POST', '/property', { label: 'Flat', type: 'dwelling' })).data;
  const operate = async (category, amount, values = {}) => f('POST', '/operation', { category, amount, label: category, date: YEAR + '-06-15', ...values });
  const getStatements = (exerciseid) => api('GET', base + '/accounting/exercise/' + exerciseid + '/statements', { token: admin.token });
  return { getStatements, admin, associate, hoa, condo: created.data, base, f, call, associates, property, operate };
}
