const KEPT = 12 * 3600000;
const RETRY = 10 * 60000;

/** Published values of the indexes of the rents. Without them, the managers enter the index. */
export default class RentIndexService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
    this.series = [];
    this.expires = 0;
  }

  async fetchIndexes() {
    return (await this.container.get('module').getFirst('rentindexes'))?.fetchIndexes() || [];
  }

  /** Asked only when a manager opens a revision, and kept some hours. */
  async getSeries() {
    if (Date.now() >= this.expires) {
      // The next ones do not wait for a service which does not answer
      this.expires = Date.now() + RETRY;
      try {
        this.series = await this.fetchIndexes();
        this.expires = Date.now() + (this.series.length > 0 ? KEPT : RETRY);
      } catch (error) {
        this.logger.warn('The indexes of the rents were not read: ' + error.message);
      }
    }
    return this.series;
  }

  /**
   * Last published index of the same quarter. Corsica and the overseas departments have their own IRL: the one of the lease is
   * found by its value, and nothing is proposed when it is not certain.
   */
  async getNext({ type, quarter, value }) {
    const found = (await this.getSeries()).filter((series) => series.type === type && series.values[quarter] === Number(value)).map(({ values }) => {
      const next = Object.keys(values).filter((key) => key > quarter && key.slice(4) === quarter.slice(4)).sort().at(-1);
      return next && { quarter: next, value: values[next] };
    });
    const isCertain = found[0] && found.every((next) => next?.quarter === found[0].quarter && next.value === found[0].value);
    return isCertain ? found[0] : undefined;
  }
}
