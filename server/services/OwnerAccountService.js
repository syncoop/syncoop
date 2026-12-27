import * as sci from '../db/sci.js';
import { divideAmount, roundAmount } from './AccountingService.js';
import { CATEGORIES } from './scichart.js';
import { getHoldings } from './scirules.js';

/**
 * Who advanced what between the owners of a property in joint ownership. What one of them pays or receives is compared to their part of it,
 * with the shares of that day: the difference is what the other ones owe to them, or the contrary.
 */
export default class OwnerAccountService {
  constructor(container) {
    this.container = container;
  }

  /** Personal money which moved with an operation: positive when it was given. Without `person`, it is the one of all the owners. */
  getMovements({ category, amount, associate, paidby }) {
    const { sign, code } = CATEGORIES[category];
    return [
      ...(code === '108' ? [{ person: associate, amount: sign * amount }] : []),
      ...(paidby ? [{ person: paidby, amount: -sign * amount }] : [])
    ];
  }

  async getAccounts(condo) {
    const people = await this.container.get('sci').getAssociates(condo._id);
    const moves = await sci.moves.getAll(condo._id);
    const accounts = new Map(people.map(({ _id, name, usufruct, total }) => [String(_id), { associate: _id, name, quota: total > 0 ? usufruct / total : 0, given: 0, taken: 0, balance: 0 }]));
    const add = (key, field, amount) => {
      const account = accounts.get(key);
      account[field] = roundAmount(account[field] + amount);
    };
    for (const operation of await sci.operations.getAll(condo._id, { state: 'confirmed', $or: [{ category: { $in: ['owner_in', 'owner_out'] } }, { paidby: { $ne: null } }] })) {
      const holdings = [...getHoldings(moves, operation.date)].filter(([, { usufruct }]) => usufruct > 0);
      if (holdings.length === 0) {
        continue;
      }
      for (const { person, amount } of this.getMovements(operation)) {
        const parts = divideAmount(amount, holdings.map(([, { usufruct }]) => usufruct)).map((part, index) => ({ key: String(holdings[index][0]), part }));
        for (const { key, part } of person ? [{ key: String(person), part: amount }] : parts) {
          add(key, part > 0 ? 'given' : 'taken', Math.abs(part));
          add(key, 'balance', part);
        }
        parts.forEach(({ key, part }) => add(key, 'balance', -part));
      }
    }
    const list = [...accounts.values()].filter(({ quota, given, taken, balance }) => quota > 0 || given || taken || balance);
    return { accounts: list, transfers: this.getTransfers(list) };
  }

  /** The fewest payments to be even: the biggest debt is paid first, to the one who is owed the most. */
  getTransfers(accounts) {
    const left = accounts.map(({ associate, balance }) => ({ associate, balance }));
    const transfers = [];
    for (let step = 0; step < accounts.length; ++step) {
      left.sort((a, b) => a.balance - b.balance);
      const [from, to] = [left[0], left.at(-1)];
      const amount = Math.min(-(from?.balance || 0), to?.balance || 0);
      if (!(amount > 0)) {
        break;
      }
      transfers.push({ from: from.associate, to: to.associate, amount });
      from.balance = roundAmount(from.balance + amount);
      to.balance = roundAmount(to.balance - amount);
    }
    return transfers;
  }
}
