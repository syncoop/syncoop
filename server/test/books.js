import { ObjectId } from 'mongodb';
import { expect } from 'chai';
import { api, waitFor } from './helpers.js';
import { context } from './setup.js';

const DAY = 86400000;

export function expectCode({ status, data }, code) {
  expect(data.code, status + ' ' + JSON.stringify(data)).to.equal(code);
}

/** Shortcuts for the books of a condominium. */
export function getBooks(c) {
  const { token } = c.admin;
  const call = (method, path, body) => api(method, c.base + path, { token, body });
  const get = async (path) => (await call('GET', path)).data;
  const getNumber = async (code) => (await get('/accounting/numbers')).find((number) => number.code === code)._id;
  const getExercise = () => get('/accounting/exercise/current');
  const getEntries = async (exerciseid) => get('/accounting/exercise/' + (exerciseid || (await getExercise())._id) + '/entries');
  return {
    call, get, getNumber, getExercise, getEntries,
    async write(debit, credit, amount, values = {}) {
      const exercise = values.exercise || (await getExercise())._id;
      return call('POST', '/accounting/exercise/' + exercise + '/entry', {
        label: 'Entry', date: new Date().toISOString(),
        splits: [{ accountnumber: await getNumber(debit), debit: amount }, { accountnumber: await getNumber(credit), credit: amount }], ...values.body
      });
    },
    async getCategory() {
      await api('POST', '/expense/category/defaults', { token });
      return waitFor(async () => (await api('GET', '/expense/categories?region=fr', { token })).data.find(({ code }) => code === 'water')?._id, 'No category');
    },
    /** Confirmed balance of the accounts, positive for a credit. */
    async getBalances(exerciseid) {
      const codes = new Map((await get('/accounting/numbers')).map(({ _id, code }) => [_id, code]));
      const result = {};
      (await getEntries(exerciseid)).filter(({ state }) => state === 'confirmed').flatMap(({ splits }) => splits).forEach(({ accountnumber, debit = 0, credit = 0 }) => {
        const code = codes.get(accountnumber);
        result[code] = Math.round(((result[code] || 0) + credit - debit) * 100) / 100;
      });
      return Object.fromEntries(Object.entries(result).filter(([, amount]) => amount !== 0));
    },
    /** Everything happened one year earlier. */
    async age(days = 366) {
      const condo = new ObjectId(c.condo._id);
      const move = async (name, fields) => {
        for (const doc of await context.db.collection(name).find({ condo }).toArray()) {
          const values = Object.fromEntries(fields.filter((field) => doc[field]).map((field) => [field, new Date(doc[field].getTime() - days * DAY)]));
          await context.db.collection(name).updateOne({ _id: doc._id }, { $set: values });
        }
      };
      await move('accountingexercices', ['fromdate', 'todate']);
      await move('accountingentries', ['date', 'period']);
      await move('expenses', ['fromdate', 'todate']);
      await move('fundings', ['date', 'firstdate']);
      for (const { _id, receipts } of await context.db.collection('fundings').find({ condo }).toArray()) {
        await context.db.collection('fundings').updateOne({ _id }, { $set: { receipts: receipts.map((item) => ({ ...item, date: new Date(item.date.getTime() - days * DAY) })) } });
      }
    }
  };
}
