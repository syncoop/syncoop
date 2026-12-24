import config from '../config.js';
import { RuleError } from './errors.js';
import { SCI_REGION } from './scirules.js';

const MAX_PROCURATIONS = 3;

/** Day of a date as `YYYY-MM-DD`, where the condominiums are. */
export const getDay = (date) => new Date(date).toLocaleDateString('en-CA', { timeZone: config.timeZone });

/** Without specific law: each co-owner has the votes of their estates. */
const defaultRules = {
  getWeights: (participants, total) => ({
    participants: participants.map((participant) => ({ ...participant, weight: participant.fraction })),
    totalweight: total
  }),
  checkProcurations: () => {},
  getSecondMajority: () => undefined,
  /** The votes by correspondence are not possible. */
  getCorrespondenceDeadline: () => undefined
};

/** French law of July 10th, 1965. */
const frenchRules = {
  /** Article 22: a co-owner with more than half of the fractions only has as many votes as all the other ones together. */
  getWeights(participants, total) {
    const major = participants.find(({ fraction }) => fraction * 2 > total);
    // Without any other co-owner, there is nothing to compare with
    const others = major ? total - major.fraction : 0;
    if (others <= 0) {
      return defaultRules.getWeights(participants, total);
    }
    return {
      participants: participants.map((participant) => ({ ...participant, weight: (participant === major) ? others : participant.fraction })),
      totalweight: others * 2
    };
  },

  /**
   * Article 22: nobody represents more than three co-owners, unless they have at most 10% of the votes with their own ones.
   * The property manager cannot represent anybody.
   */
  checkProcurations(participants, totalweight, managerid) {
    const representatives = new Map();
    participants.filter(({ procuration }) => procuration).forEach((participant) => {
      const key = participant.procuration.toString();
      representatives.set(key, [...(representatives.get(key) || []), participant]);
    });
    representatives.forEach((represented, key) => {
      if (key === managerid.toString()) {
        throw new RuleError('procuration_manager', 'The property manager cannot represent a co-owner.');
      }
      const own = participants.filter(({ owner }) => owner.toString() === key);
      const weight = [...own, ...represented].reduce((sum, participant) => sum + participant.weight, 0);
      if (represented.length > MAX_PROCURATIONS && weight * 10 > totalweight) {
        throw new RuleError('procuration_limit', 'The same person cannot represent more than three co-owners with more than 10% of the votes.');
      }
    });
  },

  /**
   * Majority of the second vote, for an item rejected with:
   * - absolute (article 25-1): at least one third of all the votes
   * - double (article 26-1): at least half of the co-owners present, represented or voting by correspondence, with one third of all the votes
   */
  getSecondMajority(majority, votes, total, attendance) {
    const hasThird = total.weight > 0 && votes.for.weight * 3 >= total.weight;
    if (majority === 'absolute' && hasThird) {
      return 'simple';
    }
    if (majority === 'double' && hasThird && votes.for.count * 2 >= attendance.present.count + attendance.represented.count + attendance.correspondence.count) {
      return 'absolute';
    }
    return undefined;
  },

  /** Decree of March 17th, 1967, article 9 bis: the form is received at least three full days before the day of the assembly. */
  getCorrespondenceDeadline(date) {
    const deadline = new Date(getDay(date));
    deadline.setUTCDate(deadline.getUTCDate() - 4);
    return deadline.toISOString().slice(0, 10);
  }
};

/** SCI: one vote by share, with the majorities of the statutes. There is neither second vote nor vote by correspondence. */
const sciRules = { ...defaultRules, byshares: true };

const RULES = { fr: frenchRules, [SCI_REGION]: sciRules };

export const getRules = (region) => RULES[region] || defaultRules;
