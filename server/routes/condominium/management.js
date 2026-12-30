import { catalogue, choices, generate } from '../../services/generators.js';
import { bookletOptions, booklet } from '../../services/booklets.js';
import { posterOptions, poster, saveHall } from '../../services/posters.js';
import { indicators } from '../../services/indicators.js';
import { templates } from '../../db/management.js';
import { InvalidRequestError } from '../../services/errors.js';
import { buildCalendar, identify } from '../../services/calendarfile.js';
import { getTexts } from '../../services/texts.js';
import { toId } from '../../db/sci.js';
import { getPlaces } from '../../services/places.js';
import { createRouter, receiveFile } from './route.js';

/** Daily management of a condominium or an SCI: the same routes for both. */
export default function (app, container) {
  const get = (name) => container.get(name);

  const dashboard = createRouter(app, container, 'indicators');
  dashboard('get', '', condo => indicators(container, condo));
  dashboard('get', '/financial', condo => condo.privatebalances ? null : indicators(container, condo, true), { everybody: true });

  const places = createRouter(app, container, 'places');
  places('get', '', (condo) => getPlaces(container, condo), { everybody: true });

  const late = createRouter(app, container, 'late', 'reminder');
  late('get', '', (condo) => get('late').getAll(condo));
  late('get', '/mobiles', (condo) => get('late').getMobiles(condo));
  late('get', '/:target', async (condo, { target }) => (await get('late').getAll(condo, target))[0]);
  late('post', '', (condo, { body, user }) => get('late').remind(condo, body, user), { action: 'sent' });

  late('post', '/:target/interest', (condo, { target, body }) => get('latefee').getProposal(condo, target, body));
  late('post', '/:target/fee', (condo, { target, body }) => get('latefee').create(condo, target, body), { action: 'created' });
  late('delete', '/fee/:itemid', (condo, { itemid }) => get('latefee').remove(condo, itemid), { action: 'deleted' });

  const letters = createRouter(app, container, 'letters', 'letter');
  letters('get', '', (condo) => get('letter').getOptions(condo));
  letters('post', '', (condo, { body }) => get('letter').create(condo, body), { action: 'created' });
  letters('post', '/template', (condo, { body }) => templates.create({ ...body, condo: condo._id }));
  letters('put', '/template/:itemid', (condo, { itemid, body }) => templates.update(condo._id, toId(itemid), body));
  letters('delete', '/template/:itemid', (condo, { itemid }) => templates.remove(condo._id, { _id: toId(itemid) }));

  const suppliers = createRouter(app, container, 'suppliers', 'supplier');
  suppliers('get', '', (condo) => get('supplier').getAll(condo));
  suppliers('post', '', (condo, { body }) => get('supplier').save(condo, body), { action: 'created' });
  suppliers('put', '/:itemid', (condo, { itemid, body }) => get('supplier').save(condo, body, itemid), { action: 'updated' });
  suppliers('delete', '/:itemid', (condo, { itemid }) => get('supplier').remove(condo, itemid), { action: 'deleted' });

  const contracts = createRouter(app, container, 'contracts', 'contract');
  contracts('post', '', (condo, { body }) => get('supplier').saveContract(condo, body), { action: 'created' });
  contracts('put', '/:itemid', (condo, { itemid, body }) => get('supplier').saveContract(condo, body, itemid), { action: 'updated' });
  contracts('delete', '/:itemid', (condo, { itemid }) => get('supplier').removeContract(condo, itemid), { action: 'deleted' });

  const matters = createRouter(app, container, 'matters', 'matter');
  const open = { open: true };
  matters('get', '', (condo, { reader }) => get('matter').getAll(condo, reader), open);
  matters('post', '', (condo, { body, reader }) => get('matter').create(condo, body, reader), { ...open, action: 'created' });
  matters('get', '/:itemid', (condo, { itemid, reader }) => get('matter').getById(condo, itemid, reader), open);
  matters('put', '/:itemid', (condo, { itemid, body, reader }) => get('matter').update(condo, itemid, body, reader), { action: 'updated' });
  matters('delete', '/:itemid', (condo, { itemid }) => get('matter').remove(condo, itemid), { action: 'deleted' });
  matters('post', '/:itemid/comment', (condo, { itemid, body, reader }) => get('matter').comment(condo, itemid, body, reader), open);
  matters('post', '/:itemid/file', (condo, { itemid, body, file, reader }) => get('matter').addFile(condo, itemid, { content: file?.buffer, name: body.name, managers: body.managers === 'true' }, reader), { ...open, upload: receiveFile });
  matters('get', '/:itemid/file/:fileid', (condo, { itemid, fileid, reader }) => get('matter').readFile(condo, itemid, fileid, reader), open);
  matters('delete', '/:itemid/file/:fileid', (condo, { itemid, fileid, reader }) => get('matter').removeFile(condo, itemid, fileid, reader), open);
  matters('post', '/:itemid/quote', (condo, { itemid, body, reader }) => get('matter').addQuote(condo, itemid, body, reader));
  matters('put', '/:itemid/quote/:quoteid', (condo, { itemid, quoteid, reader }) => get('matter').chooseQuote(condo, itemid, quoteid, reader));
  matters('delete', '/:itemid/quote/:quoteid', (condo, { itemid, quoteid, reader }) => get('matter').removeQuote(condo, itemid, quoteid, reader));

  const obligations = createRouter(app, container, 'obligations', 'condominium');
  obligations('get', '', condo => get('obligation').read(condo));
  obligations('post', '', (condo, { body, user }) => get('obligation').declare(condo, user._id, body), { action: 'updated' });
  obligations('get', '/assembly/:itemid', (condo, { itemid }) => get('obligation').proposals(condo, itemid));

  const generators = createRouter(app, container, 'generators', 'document');
  const context = (condo, { user, permissions }) => ({ container, condo, user, permissions });
  generators('get', '', (condo, req) => catalogue(context(condo, req)));
  generators('get', '/:generator/options/:field', (condo, req) => choices(context(condo, req), req.generator, req.field, req.query.lease));
  generators('post', '/:generator/preview', (condo, req) => generate(context(condo, req), req.generator, req.body));
  generators('post', '/:generator/document', (condo, req) => generate(context(condo, req), req.generator, req.body, true), { action: 'created' });

  const booklets = createRouter(app, container, 'booklets', 'document');
  booklets('post', '/options', condo => bookletOptions(container, condo));
  booklets('post', '/preview', (condo, { body }) => booklet(container, condo, body));
  booklets('post', '/document', (condo, { body }) => booklet(container, condo, body, true), { action: 'created' });

  const posters = createRouter(app, container, 'posters', 'document');
  posters('get', '', condo => posterOptions(container, condo));
  posters('put', '/hall', (condo, { body }) => saveHall(condo, body));
  posters('post', '/preview', (condo, { body }) => poster(container, condo, body));
  posters('post', '/document', (condo, { body }) => poster(container, condo, body, true), { action: 'created' });

  const logbook = createRouter(app, container, 'logbook', 'logentry');
  logbook('get', '', (condo) => get('logbook').getAll(condo), { everybody: true });
  logbook('post', '', (condo, { body }) => get('logbook').save(condo, body), { action: 'created' });
  logbook('post', '/document', (condo) => get('logbook').createDocument(condo));
  logbook('put', '/:itemid', (condo, { itemid, body }) => get('logbook').save(condo, body, itemid), { action: 'updated' });
  logbook('put', '/:itemid/complete', (condo, { itemid, body }) => get('logbook').complete(condo, itemid, body), { action: 'updated' });
  logbook('delete', '/:itemid', (condo, { itemid }) => get('logbook').remove(condo, itemid), { action: 'deleted' });

  const worksplan = createRouter(app, container, 'worksplan', 'logentry');
  worksplan('get', '', (condo, { reader }) => get('worksplan').getPlan(condo, reader.manager), { everybody: true });
  worksplan('post', '/document', (condo) => get('worksplan').createDocument(condo));
  worksplan('post', '/agenda', (condo, { body }) => get('worksplan').propose(condo, body), { action: 'updated' });
  worksplan('put', '/adoption', (condo, { body }) => get('worksplan').setAdoption(condo, body));
  worksplan('post', '/:itemid/agenda', (condo, { itemid, body }) => get('worksplan').propose(condo, body, itemid), { action: 'updated' });
  worksplan('post', '/:itemid/budget', (condo, { itemid, body }) => get('worksplan').setBudget(condo, itemid, body), { action: 'updated' });

  const meters = createRouter(app, container, 'meters', 'meter');
  meters('get', '', (condo) => get('meter').getAll(condo));
  meters('get', '/consumption', (condo, { query }) => get('meter').getDivision(condo, query));
  meters('post', '', (condo, { body }) => get('meter').save(condo, body), { action: 'created' });
  meters('post', '/readings', (condo, { body }) => get('meter').addReadings(condo, body), { action: 'updated' });
  const getContent = (file) => {
    if (!file) {
      throw new InvalidRequestError('A file is required.');
    }
    return file.buffer;
  };
  const getOptions = ({ date, type }) => ({ date: date || undefined, type: type || undefined });
  meters('post', '/import/preview', (condo, { file, body }) => get('meterimport').preview(condo, getContent(file), getOptions(body)), { upload: receiveFile });
  meters('post', '/import', (condo, { file, body }) => get('meterimport').apply(condo, getContent(file), getOptions(body)), { action: 'updated', upload: receiveFile });
  meters('get', '/links', (condo, { query }) => get('meterlink').getAll(condo, query.language));
  meters('post', '/links/agreement', (condo, { body, user }) => get('meterlink').finish(condo, user, body), { action: 'updated' });
  meters('post', '/:itemid/link', (condo, { itemid, body, user, ip }) => get('meterlink').create(condo, itemid, user, body, ip), { action: 'updated' });
  meters('delete', '/:itemid/link', (condo, { itemid }) => get('meterlink').stop(condo, itemid), { action: 'updated' });
  meters('get', '/:itemid/link/consent', (condo, { itemid }) => get('meterlink').getProof(condo, itemid));
  meters('post', '/key', (condo, { body }) => get('meter').createKey(condo, body), { action: 'created' });
  meters('delete', '/readings/:itemid', (condo, { itemid }) => get('meter').removeReading(condo, itemid), { action: 'deleted' });
  meters('put', '/:itemid', (condo, { itemid, body }) => get('meter').save(condo, body, itemid), { action: 'updated' });
  meters('delete', '/:itemid', (condo, { itemid }) => get('meter').remove(condo, itemid), { action: 'deleted' });

  const calendar = createRouter(app, container, 'calendar', 'event');
  calendar('get', '', (condo, { reader }) => get('life').getCalendar(condo, reader), { everybody: true });
  calendar('get', '/file', async (condo, { reader, user }) => ({ calendar: buildCalendar(condo.name, identify(condo, await get('life').getCalendar(condo, reader)), getTexts(user)) }), { everybody: true });
  calendar('post', '', (condo, { body, user }) => get('life').saveEvent(condo, body, undefined, user._id), { action: 'created' });
  calendar('put', '/:itemid', (condo, { itemid, body }) => get('life').saveEvent(condo, body, itemid), { action: 'updated' });
  calendar('delete', '/:itemid', (condo, { itemid }) => get('life').removeEvent(condo, itemid), { action: 'deleted' });

  const polls = createRouter(app, container, 'polls', 'poll');
  polls('get', '', (condo, { reader }) => get('life').getPolls(condo, reader), { everybody: true });
  polls('post', '', (condo, { body, reader }) => get('life').createPoll(condo, body, reader.user), { action: 'created' });
  polls('post', '/:itemid/answer', (condo, { itemid, body, reader }) => get('life').answer(condo, itemid, body, reader), open);
  polls('put', '/:itemid/close', (condo, { itemid }) => get('life').closePoll(condo, itemid), { action: 'updated' });
  polls('delete', '/:itemid', (condo, { itemid }) => get('life').removePoll(condo, itemid), { action: 'deleted' });

  const guide = createRouter(app, container, 'guide', 'assembly');
  guide('get', '', (condo) => get('guide').getFirstSteps(condo));
  guide('get', '/assembly/:itemid', (condo, { itemid }) => get('guide').getAssemblySteps(condo, itemid));
  guide('put', '/assembly/:itemid', (condo, { itemid, body }) => get('guide').check(condo, itemid, body));

  const invoices = createRouter(app, container, 'invoice', 'invoice');
  invoices('post', '/compare', (condo, { body }) => get('invoice').compare(condo, body));
}
