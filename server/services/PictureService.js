import config from '../config.js';
import { getSettings } from '../modules/settings.js';
import db, { id } from '../db/connection.js';
import * as condominiums from '../db/condominiums.js';
import * as estatesets from '../db/estatesets.js';
import * as sci from '../db/sci.js';
import { RuleError } from './errors.js';
import { getType, prepareImage } from './invoice/image.js';
import { runAlone } from './lock.js';
import { reserve } from './quota.js';

const DAY = 86400000;
const AGAIN_DAYS = 180; // Before a new search, when there was no picture
const MAX_RUN = 200;
const MAX_SIDE = 1000;
const MAX_FAILURES = 3;
const SHOWN = { state: { $in: ['found', 'uploaded'] } };

/**
 * { condo, target, state, address, source, credit, license, link, taken, file, reference, seen, checked }. The states are `found`, `none`, `failed`,
 * `uploaded` by a manager, and `removed` by one: it is not searched again. A picture which cannot be kept has a `reference` instead of a file.
 */
const pictures = db.get('pictures');
pictures.createIndex({ condo: 1, target: 1 }, { unique: true });

const getKey = (address) => ['street', 'postalcode', 'city', 'country'].map((key) => String(address?.[key] ?? '').trim().toLowerCase()).join('|');

/** One which cannot be kept needs its service. */
const isAvailable = ({ file, source }, sources) => !!file || sources.some((module) => module.id === source);

/** Pictures of the buildings of a condominium, or of the properties of an SCI: from the modules, when the operator allows them, or from the manager. */
export default class PictureService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
    const known = container.get('module').getNames('picture');
    if (config.pictures.sources.some((source) => !known.includes(source))) {
      throw new Error('PICTURES is a list of: ' + known.join(', ') + '. See .env.example.');
    }
  }

  /** In the order of PICTURES, then the ones turned on by an administrator. */
  async getSources() {
    const modules = await this.container.get('module').getActive('picture');
    const getRank = ({ id: name }) => (config.pictures.sources.includes(name) ? config.pictures.sources.indexOf(name) : Infinity);
    // The sort keeps the order of the equal ones, but not of two infinite ranks: their difference is not a number
    return modules.sort((a, b) => (getRank(a) === getRank(b) ? 0 : getRank(a) - getRank(b)));
  }

  async getTools() {
    const [geocoder, sources] = await Promise.all([this.container.get('module').getFirst('geocoder'), this.getSources()]);
    return geocoder && sources.length > 0 ? { geocoder, sources } : undefined;
  }

  async getTargets(condo) {
    if (condo.type !== 'sci') return estatesets.getAllByCondo(condo._id);
    return (await Promise.all([sci.properties.getAll(condo._id), sci.buildings.getAll(condo._id)])).flat();
  }

  async getTarget(condo, targetid) {
    return (await this.getTargets(condo)).find(({ _id }) => String(_id) === String(targetid));
  }

  async getAll(condo) {
    const [tools, list, sources] = await Promise.all([this.getTools(), pictures.find({ condo: condo._id, ...SHOWN }), this.getSources()]);
    return {
      search: !!tools,
      pictures: list.filter((picture) => isAvailable(picture, sources)).map(({ target, state, credit, license, link, taken, checked }) => ({ target, state, credit, license, link, taken, checked }))
    };
  }

  /** The first picture of each one, for the lists. Never one which is charged. */
  async addCovers(condos) {
    const list = await pictures.find({ condo: { $in: condos.map(({ _id }) => _id) }, file: { $exists: true }, ...SHOWN }, { sort: { target: 1 } });
    return condos.map((condo) => {
      const found = list.find((picture) => String(picture.condo) === String(condo._id));
      return found ? { ...condo, cover: { target: found.target, credit: found.credit, license: found.license, link: found.link, taken: found.taken, checked: found.checked } } : condo;
    });
  }

  async getContent(condo, targetid) {
    const picture = await pictures.findOne({ condo: condo._id, target: id(String(targetid)), ...SHOWN });
    if (!picture) {
      return null;
    }
    if (picture.file) {
      return { content: await this.container.get('document').readFile(condo._id, picture.file, 'jpg'), filetype: 'jpg' };
    }
    const source = (await this.getSources()).find((module) => module.id === picture.source);
    if (!source || !await reserve([['pictures', getSettings(source.id).limit ?? Infinity]])) {
      return null;
    }
    return { content: await source.show(picture.reference), filetype: 'jpg', volatile: true };
  }

  /** The previous file is only removed once the new one is saved. */
  async save(condoid, target, { content, ...values }) {
    const documents = this.container.get('document');
    const query = { condo: condoid, target: target._id };
    const previous = await pictures.findOne(query);
    const file = content && await documents.writeFile(condoid, await prepareImage(content, 0, MAX_SIDE), 'jpg');
    const kept = { ...query, address: getKey(target.address), checked: new Date(), ...Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)), ...(file && { file }) };
    const missing = Object.keys(previous || {}).filter((key) => key !== '_id' && !(key in kept));
    try {
      await pictures.update(query, { $set: kept, ...(missing.length > 0 && { $unset: Object.fromEntries(missing.map((key) => [key, ''])) }) }, { upsert: true });
    } catch (error) {
      if (file) {
        await documents.removeFile(condoid, file, 'jpg');
      }
      throw error;
    }
    if (previous?.file) {
      await documents.removeFile(condoid, previous.file, 'jpg');
    }
    return { state: kept.state };
  }

  async upload(condo, targetid, content) {
    const target = await this.getTarget(condo, targetid);
    if (!target) {
      return null;
    }
    if (!['jpeg', 'png'].includes(getType(content))) {
      throw new RuleError('picture_type', 'A JPEG or PNG picture is required.');
    }
    return runAlone('picture' + target._id, () => this.save(condo._id, target, { state: 'uploaded', content }));
  }

  /** It is not searched again by itself. */
  async remove(condo, targetid) {
    const target = await this.getTarget(condo, targetid);
    return target ? runAlone('picture' + target._id, () => this.save(condo._id, target, { state: 'removed' })) : null;
  }

  /** The building itself is removed. */
  async forget(condoid, targetid) {
    const query = { condo: id(String(condoid)), target: id(String(targetid)) };
    const picture = await pictures.findOne(query);
    await pictures.remove(query);
    if (picture?.file) {
      await this.container.get('document').removeFile(query.condo, picture.file, 'jpg');
    }
  }

  /** Asked by a manager: another picture than the previous ones, until there are no more. */
  async search(condo, targetid) {
    const target = await this.getTarget(condo, targetid);
    if (!target) {
      return null;
    }
    const tools = await this.getTools();
    if (!tools) {
      throw new RuleError('module_off', 'This service is turned off.');
    }
    return runAlone('picture' + target._id, async () => {
      const previous = await pictures.findOne({ condo: condo._id, target: target._id });
      const isSame = previous?.address === getKey(target.address);
      const isShown = previous?.state === 'uploaded' || (previous?.state === 'found' && isSame && isAvailable(previous, tools.sources));
      return this.find(condo._id, target, tools, isSame ? [...(previous.seen || []), previous.link].filter(Boolean) : [], isShown);
    });
  }

  /** When a service does not answer, nothing is saved: the next run tries again. The picture which is already shown stays when there is no other one. */
  async find(condoid, target, { geocoder, sources }, seen = [], isShown = false) {
    const position = target.address?.street ? await geocoder.find(target.address) : null;
    let failure;
    for (const source of position ? sources : []) {
      try {
        const found = await source.find(position, seen);
        if (found) {
          const { content, reference, credit, license, link, taken } = found;
          return await this.save(condoid, target, { state: 'found', source: source.id, content, reference, credit, license, link, taken: taken && new Date(taken), ...(seen.length > 0 && { seen }) });
        }
      } catch (error) {
        failure = error;
      }
    }
    if (failure) {
      throw failure;
    }
    if (position && seen.length > 0) {
      // They were all shown: from the first one
      return this.find(condoid, target, { geocoder, sources }, [], isShown);
    }
    if (isShown) {
      return { state: 'none' };
    }
    return this.save(condoid, target, { state: 'none' });
  }

  /** Asked by an administrator, without waiting for the next run: also the ones which had no picture, as another service can have one. */
  async searchAll() {
    if (!await this.getTools()) {
      throw new RuleError('module_off', 'This service is turned off.');
    }
    // It can take minutes: the answer does not wait
    this.running ??= this.runHourly(new Date(), true).catch((error) => this.logger.error(error)).finally(() => {
      this.running = undefined;
    });
    return { started: true };
  }

  async runHourly(now = new Date(), again = false) {
    const tools = await this.getTools();
    if (!tools) {
      return;
    }
    const list = [...await sci.properties.collection.find({ 'address.street': { $exists: true } }), ...await db.get('estatesets').find({ 'address.street': { $exists: true } })];
    const known = new Map((await pictures.find({}, { projection: { target: 1, state: 1, address: 1, checked: 1, file: 1, source: 1, failed: 1 } })).map((picture) => [String(picture.target), picture]));
    const archived = new Set((await db.get('condominiums').find({ archived: { $exists: true } }, { projection: { _id: 1 } })).map(({ _id }) => String(_id)));
    const isDue = ({ _id, address }) => {
      const picture = known.get(String(_id));
      return !picture || picture.state === 'failed' || (['found', 'none'].includes(picture.state) && picture.address !== getKey(address)) || (picture.state === 'found' && !isAvailable(picture, tools.sources)) || (picture.state === 'none' && (again || now - picture.checked > AGAIN_DAYS * DAY));
    };
    let failures = 0;
    // The last ones which failed are at the end: they must not keep the other ones waiting
    const getFailure = ({ _id }) => known.get(String(_id))?.failed?.getTime() ?? 0;
    const due = list.filter((target) => !archived.has(String(target.condo)) && isDue(target)).sort((a, b) => getFailure(a) - getFailure(b));
    for (const target of due.slice(0, MAX_RUN)) {
      const condo = await condominiums.getById(target.condo);
      if (!condo) {
        continue;
      }
      try {
        await this.search(condo, target._id);
        failures = 0;
      } catch (error) {
        this.logger.warn('No picture for #' + target._id + ': ' + error.message);
        await pictures.update({ condo: condo._id, target: target._id }, { $set: { failed: new Date() }, $setOnInsert: { state: 'failed', address: getKey(target.address), checked: new Date() } }, { upsert: true });
        // The service has a problem: later
        if (++failures === MAX_FAILURES) {
          return;
        }
      }
    }
  }
}
