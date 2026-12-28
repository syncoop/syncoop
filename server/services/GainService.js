import * as sci from '../db/sci.js';
import { divideAmount, roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { getCapitalGain, getOwnedYears } from './ownerrules.js';
import { addDays, getDepreciation, getToday, toDay } from './scirules.js';

const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
const AMOUNTS = ['price', 'salecosts', 'purchase', 'purchasecosts', 'works', 'depreciation'];

/** Estimate of the taxes on the sale of each property, before and after it. The notary calculates, declares and pays the real ones. */
export default class GainService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  check({ company }) {
    if (company.regime === 'is') {
      throw new RuleError('sci_regime', 'The gains of a company with the corporate tax are in its result.');
    }
  }

  /**
   * Depreciation of each property which was deducted from the furnished rentals: known for the closed years, estimated before the first one
   * and after the last one.
   */
  async getDeducted(condo, properties) {
    const totals = new Map();
    const add = (property, amount) => totals.set(String(property), roundAmount((totals.get(String(property)) || 0) + amount));
    if (condo.company.regime !== 'bic') {
      return totals;
    }
    const exercises = (await this.container.get('accounting').getAllExercises(condo._id)).filter(({ state, fromdate }) => state !== 'canceled' && toDay(fromdate) <= getToday()).sort((a, b) => a.fromdate - b.fromdate);
    if (exercises.length === 0) {
      return totals;
    }
    const before = addDays(exercises[0].fromdate, -1);
    const split = await this.container.get('rentalkind').getSplit(condo, toDay(exercises[0].todate).getUTCFullYear());
    const old = (await sci.assets.getAll(condo._id)).filter(({ component, property }) => component !== 'furniture' && property);
    const amounts = properties.map(({ _id }) => roundAmount(sum(old.filter((asset) => isSame(asset.property, _id)).map((asset) => getDepreciation(asset, before))) * split.get(_id)));
    const total = sum(amounts);
    // What is still kept for later was not deducted
    const kept = divideAmount(Math.min(total, condo.company.previousdeferred || 0), total > 0 ? amounts : amounts.map(() => 1));
    properties.forEach(({ _id }, index) => add(_id, amounts[index] - kept[index]));
    for (const exercise of exercises) {
      const closing = exercise.state === 'closed' && await sci.closings.collection.findOne({ exercise: exercise._id });
      const fiscal = closing ? closing.fiscal : (await this.container.get('sciresult').prepareClosing(condo, exercise)).fiscal;
      (fiscal?.parts || []).forEach(({ key, deducted }) => add(key, deducted));
    }
    return totals;
  }

  /** The values come from the accounts, unless the managers changed them. The ones of a sale which is recorded are certain. */
  async getAll(condo) {
    this.check(condo);
    const { regime } = condo.company;
    const properties = await sci.properties.getAll(condo._id, {}, { label: 1 });
    const operations = await sci.operations.getAll(condo._id, { state: 'confirmed', category: { $in: ['purchase', 'acquisition_fees', 'works', 'sale'] } }, { date: 1 });
    const known = await sci.gains.getAll(condo._id);
    const deducted = await this.getDeducted(condo, properties);
    const { getPart } = await this.container.get('sharekey').getDivider(condo._id);
    const result = [];
    for (const { _id, label, purchasedate, purchaseprice, saledate } of properties) {
      const own = operations.map((operation) => ({ ...operation, part: getPart(operation, _id, roundAmount(operation.amount - (operation.vat || 0))) })).filter(({ part }) => part !== undefined);
      const get = (category) => sum(own.filter((operation) => operation.category === category).map(({ part }) => part));
      const proposal = {
        price: undefined, salecosts: 0, purchase: get('purchase') || purchaseprice || 0, purchasecosts: get('acquisition_fees'), works: get('works'), depreciation: deducted.get(String(_id)) || 0, saledate: getToday()
      };
      const { _id: saved, condo: owner, created, property, ...changes } = known.find((item) => isSame(item.property, _id)) || {};
      const values = { ...proposal, ...changes, ...(saledate && { price: get('sale'), saledate }) };
      const bought = purchasedate || own.find(({ category, opening }) => category === 'purchase' && !opening)?.date;
      const missing = [!bought && 'purchasedate', !(values.purchase > 0) && 'purchase', !(values.price > 0) && 'price'].filter(Boolean);
      result.push({
        property: _id, label, sold: !!saledate, purchasedate: bought, proposal, changes, values, missing,
        ...(missing.length === 0 && await this.calculate(condo, { ...values, depreciation: values.residence ? 0 : values.depreciation }, bought))
      });
    }
    return result;
  }

  /**
   * In joint ownership, each owner has their own limits: 15,000 euros of price, and 50,000 euros of gain. An exemption is always for the share of one
   * person: the ones of a company keep the common limits.
   */
  async calculate(condo, { exemptions = [], ...values }, purchasedate) {
    const years = getOwnedYears(purchasedate, values.saledate);
    const owners = (await this.container.get('sci').getAssociates(condo._id, values.saledate)).filter(({ bare }) => bare > 0);
    const getRate = ({ _id }) => exemptions.find(({ associate }) => isSame(associate, _id))?.rate || 0;
    if (condo.company.regime !== 'bic') {
      const total = owners.reduce((value, { bare }) => value + bare, 0);
      return { result: getCapitalGain({ ...values, years, exempted: total > 0 ? owners.reduce((value, owner) => value + owner.bare * getRate(owner), 0) / total : 0 }) };
    }
    const result = getCapitalGain({ ...values, years });
    if (owners.length === 0) {
      return { result };
    }
    // The gain of a professional has other rules
    if (owners.every(({ professional }) => professional)) {
      return { professional: true };
    }
    const weights = owners.map(({ bare }) => bare);
    const parts = Object.fromEntries(AMOUNTS.map((key) => [key, divideAmount(values[key], weights)]));
    const list = owners.map((owner, index) => {
      const { _id, name, professional } = owner;
      if (professional) {
        return { associate: _id, name, professional };
      }
      const own = getCapitalGain({ ...Object.fromEntries(AMOUNTS.map((key) => [key, parts[key][index]])), years, exempted: getRate(owner) });
      return { associate: _id, name, gain: own.gain, exempt: own.exempt, exempted: own.exempted, taxable: own.taxable, socialbase: own.socialbase, taxes: own.taxes, total: own.total };
    });
    const estimated = list.filter(({ professional }) => !professional);
    const add = (get) => sum(estimated.map(get));
    return {
      result: {
        ...result, exempt: estimated.every(({ exempt }) => exempt), exempted: add(({ exempted }) => exempted), taxable: add(({ taxable }) => taxable), socialbase: add(({ socialbase }) => socialbase),
        taxes: Object.fromEntries(['income', 'social', 'surtax'].map((key) => [key, add(({ taxes }) => taxes[key])])), total: add(({ total }) => total)
      },
      owners: list
    };
  }

  /** What is sent replaces what was changed before: the empty fields come from the accounts again. */
  async save(condo, propertyid, values) {
    this.check(condo);
    if (!await sci.properties.getById(condo._id, propertyid)) {
      throw new InvalidRequestError('Unknown property.');
    }
    const gain = sci.gains.validate({ ...values, property: propertyid, condo: condo._id });
    const known = new Set((await sci.associates.getAll(condo._id)).map(({ _id }) => _id.toString()));
    // The law refuses the one of the retired and disabled people to the associates of a company
    if ((gain.exemptions || []).some(({ associate, type }) => !known.has(associate.toString()) || (type === 'modest' && condo.company.regime !== 'bic'))) {
      throw new InvalidRequestError('An exemption is not possible.');
    }
    this.logger.info('Saving capital gain of property #' + propertyid);
    const [previous] = await sci.gains.getAll(condo._id, { property: propertyid });
    return previous ? sci.gains.update(condo._id, previous._id, gain) : sci.gains.create(gain);
  }
}
