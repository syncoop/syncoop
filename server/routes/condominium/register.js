import { createRouter } from './route.js';

/** National register of the condominiums (https://www.registre-coproprietes.gouv.fr). */
export default function (app, container) {
  const register = container.get('register');
  const route = createRouter(app, container, 'register', 'condominium');

  route('get', '', (condo) => register.getState(condo));
  route('get', '/search', (condo, { query }) => register.search(condo, query));
  route('put', '', (condo, { body }) => register.save(condo, body), { action: 'updated' });
  route('get', '/sheet/:exerciseid', (condo, { exerciseid }) => register.getSheet(condo, exerciseid));
  route('get', '/accounts', (condo) => register.getAccounts(condo));
  route('put', '/accounts/:provider', (condo, { provider, body }) => register.saveAccount(condo, provider, body), { action: 'connected' });
  route('delete', '/accounts/:provider', (condo, { provider }) => register.removeAccount(condo, provider), { action: 'disconnected' });
  route('post', '/declaration/:exerciseid', (condo, { exerciseid, body }) => register.getDeclaration(condo, exerciseid, body));
  route('put', '/declaration/:exerciseid', (condo, { exerciseid, body }) => register.declare(condo, exerciseid, body), { action: 'declared' });
}
