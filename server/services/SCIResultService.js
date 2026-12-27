import * as sci from '../db/sci.js';
import * as accountingexercises from '../db/accountingexercises.js';
import * as accountingentries from '../db/accountingentries.js';
import { divideAmount, roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { change, runAlone } from './lock.js';
import { isFurnished } from './furnishedrules.js';
import { getPropertyResult, getSocialLevies, PROPERTY_MICRO } from './ownerrules.js';
import { divideStatements } from './SCIReportService.js';
import { ASSET_CODES, CATEGORIES, COMPONENTS, getAssetCodes } from './scichart.js';
import { addDays, getCorporateTax, getDepreciation, getHoldings, getShareDays, getToday, SCI_REGION, shareIncome, toDay } from './scirules.js';
import { getTexts } from './texts.js';

const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((result, value) => result + value, 0));
const UNASSIGNED = 'none';
// Usual allowance by rented property, for the small expenses of management
const FLAT_EXPENSE = 20;
const RESULT_CODES = ['6', '7'];

/** Balances with other amounts of the same accounts. */
function addAmounts(balances, amounts) {
  const lines = new Map(balances.map((line) => [line.code, line]));
  for (const { code, amount } of amounts) {
    const line = lines.get(code) || { code, amount: 0 };
    lines.set(code, { ...line, amount: roundAmount(line.amount + amount) });
  }
  return [...lines.values()];
}

/** The yearly results of an SCI: the property income of its associates, or its accounts and corporate tax. */
export default class SCIResultService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /* ---- Income tax ---- */

  getTaxYear(condoid, year) {
    return sci.taxyears.collection.findOne({ condo: condoid, year });
  }

  getYear(value) {
    const year = Number(value);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      throw new InvalidRequestError('The year is not valid.');
    }
    return year;
  }

  async saveTaxYear(condo, value, { prorata, adjustments, flatrate, energyworks }) {
    const year = this.getYear(value);
    const values = sci.taxyears.validate({ condo: condo._id, year, prorata: !!prorata, adjustments: adjustments || [], flatrate, energyworks });
    const missing = ['flatrate', 'energyworks'].filter((key) => values[key] === undefined);
    return sci.taxyears.collection.update({ condo: condo._id, year }, { $set: values, ...(missing.length > 0 && { $unset: Object.fromEntries(missing.map((key) => [key, ''])) }) }, { upsert: true });
  }

  /**
   * Property income of a calendar year, with what was received and paid during it. The lines are the ones of the annex 1 of the form
   * 2072-S: the charges paid by the tenants are neither an income nor an expense, except the provisions of a condominium, deducted
   * entirely (13) then corrected the next year (14).
   */
  async getIncome(condo, value) {
    const year = this.getYear(value);
    if (condo.company.regime === 'is') {
      throw new RuleError('sci_regime', 'The company has no property income.');
    }
    const income = await this.calculateIncome(condo, year);
    return condo.company.regime === 'bic' ? { ...income, ...await this.getOwnerIncome(condo, year, income) } : income;
  }

  /**
   * The same for each owner of unfurnished rentals: flat rate and real expenses, with the deficits of the previous years. The flat rate
   * applies by itself under its limit, unless they chose the real expenses.
   */
  async getOwnerIncome(condo, year, current) {
    const exercises = (await this.container.get('accounting').getAllExercises(condo._id)).filter(({ state }) => state !== 'canceled');
    const first = Math.min(year, ...exercises.map(({ todate }) => todate.getUTCFullYear()));
    const known = new Map();
    let owners = [];
    for (let value = first; value <= year; ++value) {
      const income = value === year ? current : await this.calculateIncome(condo, value);
      const { flatrate, energyworks = 0 } = await this.getTaxYear(condo._id, value) || {};
      const people = income.associates.filter(({ quota }) => quota > 0);
      const [works, before] = [energyworks, value === first ? condo.company.previousproperty || 0 : 0].map((amount) => (people.length > 0 ? divideAmount(amount, people.map(({ quota }) => quota)) : []));
      owners = people.map(({ associate, name, quota, gross, expenses, interests }, index) => {
        const deficits = [...(before[index] > 0 ? [{ year: value - 1, amount: before[index] }] : []), ...(known.get(String(associate)) || [])];
        const [micro, real] = [true, false].map((flat) => {
          const result = getPropertyResult({ gross, expenses, interests, deficits, year: value, energyworks: works[index], micro: flat });
          return { ...result, social: getSocialLevies('property', result.taxable, value) };
        });
        const allowed = gross <= PROPERTY_MICRO.limit;
        return { associate, name, quota, allowed, used: allowed && flatrate !== false ? 'micro' : 'real', micro, real };
      });
      owners.forEach((owner) => known.set(String(owner.associate), owner[owner.used].deficits));
    }
    const { flatrate, energyworks } = await this.getTaxYear(condo._id, year) || {};
    return { owners, flatrate, energyworks, limit: PROPERTY_MICRO.limit };
  }

  async calculateIncome(condo, year) {
    const isCompany = condo.company.regime === 'ir';
    const from = new Date(Date.UTC(year, 0, 1));
    const to = new Date(Date.UTC(year, 11, 31));
    const isInYear = (date) => toDay(date) >= from && toDay(date) <= to;
    const properties = await sci.properties.getAll(condo._id, {}, { label: 1 });
    const buckets = new Map([...properties.map(({ _id }) => _id.toString()), UNASSIGNED].map((key) => [key, { amounts: {}, charges: 0, recoverable: 0 }]));
    const add = (key, line, amount) => {
      const bucket = buckets.get(String(key)) || buckets.get(UNASSIGNED);
      bucket.amounts[line] = roundAmount((bucket.amounts[line] || 0) + amount);
    };

    // The furnished rentals are an income of another kind, with the expenses of the properties which only have them
    const furnished = this.container.get('furnished');
    const receipts = await furnished.getReceipts(condo);
    const received = receipts.filter((item) => item.year === year && item.furnished);
    const split = await this.container.get('rentalkind').getSplit(condo, year, receipts);
    const commercial = { receipts: sum(received.map(({ amount }) => amount)), expenses: sum(received.map(({ commission = 0 }) => commission)) };

    for (const lease of (await sci.leases.getAll(condo._id)).filter((item) => !isFurnished(item))) {
      const { payments } = await this.container.get('rental').getAccount(lease);
      const rate = 1 + (lease.vat || 0) / 100; // The VAT is not an income
      const bucket = buckets.get(lease.property.toString());
      const addRent = (rent, charges) => {
        // The charges with a fixed amount are a part of the rent
        add(lease.property, '1', lease.flatcharges ? rent + charges : rent);
        bucket.charges = roundAmount(bucket.charges + (lease.flatcharges ? 0 : charges));
      };
      for (const { date, rent, charges, vat, fees, advance, credit, rentshare = 1, refunds, returned } of payments) {
        if (isInYear(date)) {
          // A credit is not money received: it only replaces it, for a part of the next rents
          const moved = credit ? roundAmount((rent + charges + vat + fees) / rate) : 0;
          const free = credit ? 0 : roundAmount(sum([advance, ...refunds.map(({ amount }) => amount)]) / rate);
          addRent(rent + free - moved * rentshare, charges - moved * (1 - rentshare));
          add(lease.property, '3', fees);
        }
        // The part of a call which is due again
        returned.filter((refund) => !credit && isInYear(refund.date)).forEach((refund) => {
          addRent(-refund.rent, -refund.charges);
          add(lease.property, '3', -refund.fees);
        });
        [...refunds, ...(credit ? returned : [])].filter((refund) => isInYear(refund.date)).forEach(({ amount, fees: unpaid = 0 }) => {
          const back = (amount - unpaid) / rate;
          addRent(-back * rentshare, -back * (1 - rentshare));
          add(lease.property, '3', -unpaid);
        });
      }
    }
    split.bare.forEach((property) => add(property, '7', FLAT_EXPENSE));
    const addCommercial = (code, amount) => {
      commercial.expenses = roundAmount(commercial.expenses + (code[0] === '6' ? amount : 0));
    };

    for (const operation of await sci.operations.getAll(condo._id, { state: 'confirmed', date: { $gte: from, $lte: to } })) {
      const { category, recoverable = 0, interest = 0, insurance = 0 } = operation;
      const amount = roundAmount(operation.amount - (operation.vat || 0));
      const { line, code } = CATEGORIES[category];
      if (category === 'loan_payment') {
        split.divide(operation, roundAmount(interest + insurance)).forEach(({ item, amount: cost }) => {
          const part = split.get(item);
          addCommercial('6', cost * part);
          add(item ?? UNASSIGNED, '17', cost * (1 - part));
        });
      } else {
        const recoverables = split.divide(operation, recoverable);
        split.divide(operation, amount).forEach(({ item, amount: own }, index) => {
          const part = split.getOperation({ category, property: item });
          addCommercial(code, own * part);
          if (line && part < 1) {
            add(item ?? UNASSIGNED, line, (line === '13' ? own : own - recoverables[index].amount) * (1 - part));
            const bucket = buckets.get(String(item)) || buckets.get(UNASSIGNED);
            bucket.recoverable = roundAmount(bucket.recoverable + recoverables[index].amount * (1 - part));
          }
        });
      }
    }
    const { prorata = false, adjustments = [] } = await this.getTaxYear(condo._id, year) || {};
    adjustments.forEach(({ line, property, amount }) => add(property ?? UNASSIGNED, line, amount));

    const complete = ({ amounts, charges, recoverable }) => {
      const get = (line) => amounts[line] || 0;
      const gross = sum(['1', '3'].map(get));
      const expenses = roundAmount(sum(['6', '7', '8', '9', '10', '11', '12', '13'].map(get)) - get('14'));
      return { lines: { ...amounts, 5: gross, 16: expenses, 17: get('17'), 18: roundAmount(gross - expenses - get('17')) }, charges, recoverable };
    };
    const list = [...properties.map(({ _id, label }) => ({ property: _id, label, ...complete(buckets.get(_id.toString())) })), { property: null, ...complete(buckets.get(UNASSIGNED)) }]
      .filter(({ property, lines }) => (property && split.get(property) < 1) || Object.values(lines).some((amount) => amount !== 0));
    const total = {};
    list.forEach(({ lines }) => Object.entries(lines).forEach(([line, amount]) => {
      total[line] = roundAmount((total[line] || 0) + amount);
    }));

    const moves = await sci.moves.getAll(condo._id);
    const associates = await sci.associates.getAll(condo._id, {}, { num: 1 });
    const holdings = getHoldings(moves, to);
    const starts = getShareDays(moves, from, to);
    const shared = starts.size > 0 ? shareIncome({ gross: total[5] || 0, expenses: total[16] || 0, interests: total[17] || 0 }, moves, from, to, prorata) : [];
    return {
      year, prorata, adjustments, properties: list, total,
      ...(!isCompany && { furnished: split.furnished, unfurnished: split.unfurnished }), unassigned: list.some(({ property }) => !property),
      ...(isCompany && (received.length > 0 || split.hasFurnished) && { commercial: { ...commercial, result: roundAmount(commercial.receipts - commercial.expenses), ...await furnished.getShare(condo, year, receipts) } }),
      drafts: await sci.operations.count(condo._id, { state: 'draft', date: { $gte: from, $lte: to } }),
      associates: shared.map((share) => ({
        ...share, name: associates.find(({ _id }) => isSame(_id, share.associate))?.name, ...(holdings.get(share.associate) || { usufruct: 0, bare: 0 })
      })).filter(({ associate, usufruct, bare }) => usufruct + bare > 0 || Object.values(starts.get(associate)).some((days) => days > 0))
    };
  }

  /** Summary to fill in the returns of the company and of its associates, shared with them. */
  async generateIncomeDocument(condo, value) {
    const { year } = await this.getIncome(condo, value);
    return runAlone('income' + condo._id, async () => {
      const user = await this.container.get('fundraising').getManagerUser(condo);
      return this.container.get('document').generateDocument(condo._id, 'taxsummary', { condoid: condo._id, year }, user, { name: getTexts(user).taxsummary + ' ' + year, category: 'taxes' });
    });
  }

  /* ---- Fixed assets ---- */

  async getAssets(condoid, date = new Date()) {
    return (await sci.assets.getAll(condoid, {}, { startdate: 1, _id: 1 })).map((asset) => {
      const depreciation = getDepreciation(asset, date);
      return { ...asset, depreciation, net: asset.disposaldate && toDay(asset.disposaldate) <= toDay(date) ? 0 : roundAmount(asset.value - depreciation) };
    });
  }

  /** Last day whose depreciation is in the books for good: of a closed year, or of the opening balances. */
  async getLastDepreciation(condo) {
    if (condo.company.regime === 'ir') {
      return undefined;
    }
    // The years with the flat rate have no depreciation in the books
    const flat = (await sci.closings.getAll(condo._id, { micro: true })).map(({ exercise }) => exercise.toString());
    const closed = (await this.container.get('accounting').getAllExercises(condo._id, ['closed'])).filter(({ _id }) => !flat.includes(_id.toString())).map(({ todate }) => toDay(todate).getTime());
    if (closed.length > 0) {
      return new Date(Math.max(...closed));
    }
    const { done, date } = await this.container.get('sciopening').getProposal(condo);
    return done ? addDays(date, -1) : undefined;
  }

  /** What was already depreciated does not change: the next years, and the disposal, continue from it. */
  async checkAsset(condo, previous, asset) {
    const last = await this.getLastDepreciation(condo);
    const isOld = (date) => !!date && !!last && toDay(date) <= last;
    const getDay = (date) => (date ? toDay(date).getTime() : undefined);
    const getCode = (item) => item && getAssetCodes(item.component).code;
    const isChanged = ['value', 'years'].some((key) => previous?.[key] !== asset?.[key]) || getCode(previous) !== getCode(asset) || getDay(previous?.startdate) !== getDay(asset?.startdate);
    if ((isChanged && (isOld(previous?.startdate) || isOld(asset?.startdate)))
      || (getDay(previous?.disposaldate) !== getDay(asset?.disposaldate) && (isOld(previous?.disposaldate) || isOld(asset?.disposaldate)))) {
      throw new RuleError('asset_closed', 'The asset is already in the accounts of a closed year, or in the opening balances.');
    }
  }

  removeAsset(condo, assetid) {
    return change(condo._id, async () => {
      const previous = await sci.assets.getById(condo._id, assetid);
      if (previous) {
        await this.checkAsset(condo, previous);
      }
      return sci.assets.remove(condo._id, { _id: assetid });
    });
  }

  /** Of a property, or divided between the ones of a key: one for each, as they can be sold apart. */
  async saveAsset(condo, { key, ...values }, assetid = undefined) {
    if (key && !assetid) {
      const divider = await this.container.get('sharekey').getDivider(condo._id);
      const created = [];
      for (const { item, amount } of divider.divide({ key: await this.checkKey(condo, key), date: values.startdate || new Date() }, roundAmount(Number(values.value) || 0))) {
        created.push(await this.saveAsset(condo, { ...values, property: item, value: amount }));
      }
      return created[0];
    }
    const asset = sci.assets.validate({ ...values, condo: condo._id });
    if (asset.component === 'land' && asset.years > 0) {
      throw new RuleError('asset_land', 'The land is not depreciated.');
    }
    if (asset.property && !await sci.properties.getById(condo._id, asset.property)) {
      throw new InvalidRequestError('Unknown property.');
    }
    return change(condo._id, async () => {
      const previous = assetid && await sci.assets.getById(condo._id, assetid);
      if (assetid && !previous) {
        return null;
      }
      await this.checkAsset(condo, previous, asset);
      return assetid ? sci.assets.update(condo._id, assetid, asset) : sci.assets.create(asset);
    });
  }

  async checkKey(condo, key) {
    if (!await this.container.get('sharekey').getById(condo._id, sci.toId(key))) {
      throw new InvalidRequestError('Unknown share key.');
    }
    return key;
  }

  /** Suggested components of a property, or of the ones of a key: the values have to be checked with the actual state of the building. */
  async createComponents(condo, { property, key, land, building, startdate }) {
    if (!(Number(building) > 0) || !(Number(land || 0) >= 0)) {
      throw new InvalidRequestError('The value of the building is required.');
    }
    if (key) {
      const { divide } = await this.container.get('sharekey').getDivider(condo._id);
      const operation = { key: await this.checkKey(condo, key), date: startdate || new Date() };
      const lands = divide(operation, roundAmount(Number(land || 0)));
      const created = [];
      for (const [index, { item, amount }] of divide(operation, roundAmount(Number(building))).entries()) {
        created.push(...await this.createComponents(condo, { property: item, land: lands[index].amount, building: amount, startdate }));
      }
      return created;
    }
    const parts = divideAmount(building, COMPONENTS.map(({ part }) => part));
    const values = [
      ...(Number(land) > 0 ? [{ component: 'land', value: Number(land), years: 0 }] : []),
      ...COMPONENTS.map(({ component, years }, index) => ({ component, years, value: parts[index] }))
    ].filter(({ value }) => value > 0);
    const target = property && await sci.properties.collection.findOne({ condo: condo._id, _id: sci.toId(property) });
    if (!target) {
      throw new InvalidRequestError('Unknown property.');
    }
    const assets = values.map((asset) => sci.assets.validate({ ...asset, label: target.label, property, startdate, condo: condo._id }));
    return change(condo._id, async () => {
      const created = [];
      for (const asset of assets) {
        await this.checkAsset(condo, undefined, asset);
        created.push(await sci.assets.create(asset));
      }
      return created;
    });
  }

  /* ---- Accounts ---- */

  /** Balance of each account of the year, from its confirmed entries or from its drafts: positive for a credit. */
  async getBalances(condo, exercise, wanted = 'confirmed') {
    const accounting = this.container.get('accounting');
    const numbers = await accounting.getAllAccountingNumbers(SCI_REGION, undefined, undefined, null);
    const children = await accounting.getAllAccountingNumbers(SCI_REGION, undefined, undefined, condo._id);
    const known = new Map([...numbers, ...children].map((number) => [number._id.toString(), number]));
    const sums = (await accountingentries.getSums(condo._id, exercise._id)).filter(({ state }) => state === wanted);
    return sums.map(({ number, debit, credit }) => {
      const { code, label } = known.get(number.toString()) || { code: '???', label: '' };
      return { number, code, label, amount: roundAmount(credit - debit) };
    }).filter(({ amount }) => amount !== 0).sort((a, b) => a.code.localeCompare(b.code));
  }

  /**
   * Entries of the end of the year which are not written yet, with the corporate tax or the tax result of an owner. With the flat rate, only
   * what is sold leaves the books. `expected` are other amounts to count, for a forecast.
   */
  async prepareClosing(condo, exercise, adjustments = 0, micro = !!condo.company.micro, expected = []) {
    const { regime } = condo.company;
    const isOwner = regime === 'bic';
    const isFlat = isOwner && micro;
    const balances = addAmounts(await this.getBalances(condo, exercise), expected);
    const lines = [];
    const depreciated = new Set();
    const depreciations = [];
    if (regime !== 'ir') {
      const before = addDays(exercise.fromdate, -1);
      const last = isOwner ? await this.getLastDepreciation(condo) : before;
      for (const asset of await sci.assets.getAll(condo._id)) {
        const { label, component, value, disposaldate } = asset;
        if (toDay(asset.startdate) > toDay(exercise.todate) || (disposaldate && toDay(disposaldate) < toDay(exercise.fromdate))) {
          continue;
        }
        const isSold = disposaldate && toDay(disposaldate) <= toDay(exercise.todate);
        depreciated.add(String(asset.property));
        if (isFlat && !isSold) {
          continue;
        }
        const codes = getAssetCodes(component);
        const total = getDepreciation(asset, exercise.todate);
        // The years without depreciation in the books are considered as depreciated: they never reduce the result afterwards
        const passed = isFlat ? total : getDepreciation(asset, before);
        const missing = isOwner ? roundAmount(passed - (last ? getDepreciation(asset, last) : 0)) : 0;
        const year = roundAmount(total - passed);
        depreciations.push({ property: asset.property, component, amount: year });
        lines.push(
          { label: 'Amortissements antérieurs - ' + label + ' (' + component + ')', splits: [{ code: '108', debit: missing }, { code: codes.depreciation, credit: missing }], charge: 0 },
          { label: 'Amortissement - ' + label + ' (' + component + ')', splits: [{ code: '681', debit: year }, { code: codes.depreciation, credit: year }], charge: year }
        );
        if (isSold) {
          const net = roundAmount(value - total);
          lines.push({
            label: 'Sortie - ' + label + ' (' + component + ')', charge: net,
            splits: [{ code: codes.depreciation, debit: total }, { code: '657', debit: net }, { code: codes.code, credit: value }]
          });
        }
      }
    }
    if (regime !== 'is') {
      lines.push(...await this.getSoldProperties(condo, exercise, depreciated));
    }
    const current = sum(balances.filter(({ code }) => RESULT_CODES.includes(code[0])).map(({ amount }) => amount));
    const beforetax = roundAmount(current - sum(lines.map(({ charge }) => charge)));
    let tax = { tax: 0, losses: 0, base: 0, usedlosses: 0 };
    if (regime === 'is') {
      const months = Math.round((toDay(exercise.todate) - toDay(exercise.fromdate)) / (24 * 3600 * 1000) / 30.4);
      tax = getCorporateTax({ profit: roundAmount(beforetax + adjustments), previouslosses: await this.getPreviousLosses(condo, exercise), months, reduced: !!condo.company.reducedrate });
      lines.push({ label: 'Impôt sur les sociétés ' + exercise.label, splits: [{ code: '695', debit: tax.tax }, { code: '444', credit: tax.tax }], charge: tax.tax });
    }
    const fiscal = isOwner ? await this.container.get('furnished').getResult(condo, exercise, { balances, depreciations, adjustments, micro }) : undefined;
    if (fiscal) {
      tax.losses = fiscal.losses;
    }
    return {
      balances, lines: lines.filter(({ splits }) => splits.some(({ debit, credit }) => debit || credit)), beforetax, tax, result: roundAmount(beforetax - tax.tax),
      taxable: fiscal ? fiscal.taxable : roundAmount(beforetax + adjustments), fiscal
    };
  }

  /** Without depreciation, a property leaves the accounts with the value of its purchase and works. */
  async getSoldProperties(condo, { fromdate, todate }, depreciated = new Set()) {
    const lines = [];
    for (const { _id, label } of await sci.properties.getAll(condo._id, { saledate: { $gte: toDay(fromdate), $lte: toDay(todate) } })) {
      if (depreciated.has(String(_id))) {
        continue;
      }
      const { land, total } = await this.container.get('rentalkind').getCosts(condo._id, _id);
      lines.push({ label: 'Sortie - ' + label, charge: total, splits: [{ code: '657', debit: total }, { code: '211', credit: land }, { code: '213', credit: total - land }] });
    }
    return lines;
  }

  /** The unfurnished properties of an owner can stay without fixed assets, as they are not depreciated. */
  async getPlainCosts(condo, { todate }) {
    if (condo.company.regime !== 'bic') {
      return 0;
    }
    const kinds = this.container.get('rentalkind');
    const split = await kinds.getSplit(condo, toDay(todate).getUTCFullYear());
    let total = 0;
    for (const { _id, saledate } of await sci.properties.getAll(condo._id)) {
      if (split.get(_id) === 0 && !(saledate && toDay(saledate) <= toDay(todate)) && await sci.assets.count(condo._id, { property: _id }) === 0) {
        total += (await kinds.getCosts(condo._id, _id, todate)).total;
      }
    }
    return roundAmount(total);
  }

  async getPreviousLosses(condo, exercise) {
    const exercises = (await this.container.get('accounting').getAllExercises(condo._id, ['closed'])).filter(({ fromdate }) => fromdate < exercise.fromdate).sort((a, b) => b.fromdate - a.fromdate);
    const closing = exercises[0] && await sci.closings.collection.findOne({ exercise: exercises[0]._id });
    return closing ? closing.losses : condo.company.previouslosses || 0;
  }

  /** Balance sheet and income statement, with the entries of the closing. */
  async divide({ balances, lines }) {
    const chart = await this.container.get('accounting').getAllAccountingNumbers(SCI_REGION, undefined, undefined, null);
    const amounts = addAmounts(balances, lines.flatMap(({ splits }) => splits).map(({ code, debit = 0, credit = 0 }) => ({ code, amount: credit - debit })));
    const divided = divideStatements(amounts.map(({ code, label, amount }) => ({ code, label: label ?? chart.find((number) => number.code === code)?.label, amount })));
    return { ...divided, totals: Object.fromEntries(['assets', 'liabilities', 'expenses', 'income'].map((side) => [side, sum(divided[side].map(({ amount }) => amount))])) };
  }

  /** Income statement expected at the end of the current year, with the tax it would give. */
  async getForecast(condo, exercise) {
    const expected = await this.container.get('sciforecast').getExpected(condo, exercise);
    if (!expected) {
      return undefined;
    }
    const prepared = await this.prepareClosing(condo, exercise, 0, undefined, expected);
    const { expenses, income, result, totals } = await this.divide(prepared);
    return { expenses, income, result, totals: { expenses: totals.expenses, income: totals.income }, tax: { ...prepared.tax, taxable: prepared.taxable } };
  }

  /** Balance sheet and income statement of a year. Before its end, they include the estimated entries of the closing. */
  async getStatements(condo, exerciseid, adjustments = 0) {
    const exercise = await this.container.get('accounting').getExercise(condo._id, exerciseid);
    if (!exercise) {
      return null;
    }
    const closing = await sci.closings.collection.findOne({ exercise: exercise._id });
    const closed = exercise.state === 'closed' && !!closing;
    const prepared = closed ? { balances: await this.getBalances(condo, exercise), lines: [] } : await this.prepareClosing(condo, exercise, Number(adjustments) || 0);
    const { all, expenses, income, result, assets, liabilities, totals } = await this.divide(prepared);
    const booked = -sum(all.filter(({ code }) => ASSET_CODES.includes(code)).map(({ amount }) => amount));
    const micro = closed ? !!closing.micro : !!condo.company.micro;
    const known = condo.company.regime !== 'ir' && !micro
      ? await this.getPlainCosts(condo, exercise) + sum((await sci.assets.getAll(condo._id)).filter(({ startdate, disposaldate }) => toDay(startdate) <= toDay(exercise.todate) && (!disposaldate || toDay(disposaldate) > toDay(exercise.todate))).map(({ value }) => value))
      : booked;
    return {
      exercise, closed, closing, expenses, income, result, assets, liabilities,
      totals,
      ...(condo.company.regime === 'bic' && { fiscal: closed ? closing.fiscal : prepared.fiscal, micro }),
      tax: closed ? { tax: closing.tax, losses: closing.losses, taxable: closing.taxable } : { ...prepared.tax, taxable: prepared.taxable },
      assetgap: roundAmount(booked - known)
    };
  }

  /** Write the entries of the end of the year, close it, and open the next one with the balances. */
  closeExercise(condo, exerciseid, { adjustments } = {}) {
    return change(condo._id, async () => {
      const accounting = this.container.get('accounting');
      const operations = this.container.get('scioperation');
      const exercise = await accounting.getExercise(condo._id, exerciseid);
      if (!exercise) {
        return null;
      }
      if (exercise.state !== 'opened' || getToday() <= toDay(exercise.todate)) {
        throw new RuleError('close_early', 'The year is not over, or not opened.');
      }
      const period = { date: { $gte: toDay(exercise.fromdate), $lte: toDay(exercise.todate) }, state: 'draft' };
      const drafts = await accounting.getAllEntriesOnExercise(condo._id, exercise._id, undefined, undefined, undefined, 'draft');
      if (await sci.operations.count(condo._id, period) > 0 || drafts.length > 0) {
        throw new RuleError('close_drafts', 'Some operations of the year are not confirmed.');
      }
      await this.container.get('scireport').checkYear(condo, exercise);
      const correction = roundAmount(Number(adjustments) || 0);
      const statements = await this.getStatements(condo, exercise._id, correction);
      if (statements.assetgap !== 0) {
        throw new RuleError('close_assets', 'The fixed assets do not match the purchases.');
      }
      const prepared = await this.prepareClosing(condo, exercise, correction);
      this.logger.info('Closing exercise #' + exercise._id + ' of SCI #' + condo._id);
      for (const { label, splits } of prepared.lines) {
        await operations.writeEntry(condo._id, exercise, { label, date: exercise.todate, type: 'closing' }, splits);
      }
      const balances = await this.getBalances(condo, exercise);
      const kept = balances.filter(({ code }) => !RESULT_CODES.includes(code[0]));
      const result = sum(balances.filter(({ code }) => RESULT_CODES.includes(code[0])).map(({ amount }) => amount));
      const next = await operations.getExercise(condo._id, addDays(exercise.todate, 1));
      await operations.writeEntry(condo._id, next, { label: 'À-nouveaux ' + exercise.label, date: next.fromdate, type: 'opening' }, [
        ...kept.map(({ number, amount }) => ({ number, credit: amount })),
        // Nothing has to be decided about the result of an owner
        { code: condo.company.regime === 'bic' ? '108' : (result < 0 ? '129' : '120'), credit: result }
      ]);
      await sci.closings.create({
        condo: condo._id, exercise: exercise._id, result, tax: prepared.tax.tax, taxable: prepared.taxable, losses: prepared.tax.losses, adjustments: correction,
        ...(prepared.fiscal && { fiscal: prepared.fiscal, micro: prepared.fiscal.micro })
      });
      await accountingexercises.updateState(condo._id, exercise._id, 'closed');
      if (next.state === 'draft') {
        await accounting.updateExerciseState(condo._id, next._id, 'opened');
      }
      return this.getStatements(condo, exercise._id);
    });
  }

  /** What the associates decided about the result: dividends according to the usufruct, reserves, and the rest for later. */
  allocateResult(condo, exerciseid, { date, dividends = 0, reserves = 0 }) {
    return change(condo._id, async () => {
      const closing = await sci.closings.collection.findOne({ condo: condo._id, exercise: exerciseid });
      if (!closing) {
        return null;
      }
      if (closing.allocation || closing.fiscal) {
        throw new RuleError('allocation_done', 'The result is already allocated.');
      }
      const operations = this.container.get('scioperation');
      const day = toDay(date || new Date());
      const exercise = await operations.getExercise(condo._id, day);
      if (toDay(exercise.fromdate) <= toDay((await this.container.get('accounting').getExercise(condo._id, exerciseid)).fromdate)) {
        throw new InvalidRequestError('The date is before the end of the year.');
      }
      const balances = await this.getBalances(condo, exercise);
      const get = (code) => balances.find((line) => line.code === code)?.amount || 0;
      const [dividend, reserve] = [dividends, reserves].map((amount) => roundAmount(Number(amount) || 0));
      const { result } = closing;
      const debt = -get('119'); // Losses of the previous years, to cover first
      const carried = get('110');
      const lines = [];
      let rest;
      if (result >= 0) {
        const covered = Math.min(debt, result);
        rest = roundAmount(result - covered - dividend - reserve);
        lines.push({ code: '120', debit: result }, { code: '119', credit: covered }, { code: '1068', credit: reserve }, { code: '110', credit: rest });
        if (dividend + reserve > 0 && debt > covered) {
          rest = -Infinity;
        }
      } else {
        const used = Math.min(carried, -result);
        rest = roundAmount(carried - used - dividend - reserve);
        lines.push({ code: '129', credit: -result }, { code: '110', debit: used }, { code: '119', debit: -result - used });
      }
      if (dividend < 0 || reserve < 0 || (result < 0 && dividend + reserve > 0) || roundAmount(carried + Math.min(0, rest)) < 0) {
        throw new RuleError('allocation_limit', 'The dividends and the reserves are higher than the available result.');
      }
      const associates = await this.container.get('sci').getAssociates(condo._id, day);
      const holders = associates.filter(({ usufruct }) => usufruct > 0);
      if (dividend > 0 && holders.length === 0) {
        throw new RuleError('shares_missing', 'Nobody has shares.');
      }
      const parts = divideAmount(dividend, holders.map(({ usufruct }) => usufruct));
      holders.forEach((associate, index) => lines.push({ code: '457', owner: associate, credit: parts[index] }));
      const entry = await operations.writeEntry(condo._id, exercise, { label: 'Affectation du résultat', date: day, type: 'closing' }, lines);
      const allocation = {
        date: day, dividends: dividend, reserves: reserve, carried: result >= 0 ? rest : result, ...(entry && { entry: entry._id }),
        parts: dividend > 0 ? holders.map(({ _id }, index) => ({ associate: _id, amount: parts[index] })) : []
      };
      await sci.closings.set(condo._id, closing._id, { allocation });
      for (const [index, { _id, name }] of (dividend > 0 ? holders : []).entries()) {
        if (parts[index] > 0) {
          await operations.createDraft({ condo: condo._id, date: day, category: 'dividends', label: 'Dividendes - ' + name, amount: parts[index], associate: _id, source: 'dividend:' + closing._id + ':' + _id });
        }
      }
      return allocation;
    });
  }

  /* ---- Export ---- */

  /** The standard file asked by the tax administration: 18 fields separated by tabs, the entries in the order of their confirmation. */
  async getEntriesFile(condo, exerciseid) {
    const accounting = this.container.get('accounting');
    const exercise = await accounting.getExercise(condo._id, exerciseid);
    if (!exercise) {
      return null;
    }
    const numbers = new Map([
      ...await accounting.getAllAccountingNumbers(SCI_REGION, undefined, undefined, null), ...await accounting.getAllAccountingNumbers(SCI_REGION, undefined, undefined, condo._id)
    ].map((number) => [number._id.toString(), number]));
    const entries = (await accounting.getAllEntriesOnExercise(condo._id, exercise._id, undefined, undefined, undefined, 'confirmed'))
      .sort((a, b) => a.num - b.num);
    const journals = { payment: ['BQ', 'Banque'], invoice: ['VE', 'Loyers'], opening: ['AN', 'À-nouveaux'] };
    const day = (date) => new Date(date).toISOString().slice(0, 10).replaceAll('-', '');
    const text = (value) => String(value ?? '').replace(/[\t\r\n|]+/g, ' ').trim();
    const amount = (value) => (value || 0).toFixed(2).replace('.', ',');
    const rows = [['JournalCode', 'JournalLib', 'EcritureNum', 'EcritureDate', 'CompteNum', 'CompteLib', 'CompAuxNum', 'CompAuxLib', 'PieceRef', 'PieceDate', 'EcritureLib', 'Debit', 'Credit', 'EcritureLet', 'DateLet', 'ValidDate', 'Montantdevise', 'Idevise']];
    entries.forEach((entry) => {
      const [journal, name] = journals[entry.type] || ['OD', 'Opérations diverses'];
      entry.splits.forEach(({ accountnumber, debit, credit }) => {
        const { code = '', label, parent } = numbers.get(accountnumber.toString()) || {};
        const main = numbers.get(String(parent));
        const isAuxiliary = main && ['411', '455', '457'].includes(main.code);
        rows.push([
          journal, name, entry.num, day(entry.date),
          (isAuxiliary ? main.code : code.replace('-', '')).padEnd(6, '0'), isAuxiliary ? main.label : label, isAuxiliary ? code : '', isAuxiliary ? label : '',
          entry._id.toString().slice(-8), day(entry.date), entry.label, amount(debit), amount(credit), '', '', day(entry.validated), '', ''
        ].map(text));
      });
    });
    return { filename: (condo.company.siren || '000000000') + 'FEC' + day(exercise.todate) + '.txt', content: rows.map((row) => row.join('\t')).join('\r\n') + '\r\n' };
  }
}
