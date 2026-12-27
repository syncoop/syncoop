import { access, constants, mkdir } from 'node:fs/promises';
import config from '../config.js';
import db from '../db/connection.js';
import { getSchedule } from '../jobs/schedule.js';

const HOUR = 3600 * 1000;

/** State of the server, for a monitoring: it says what does not work, and nothing about the data nor the errors. */
export default class HealthService {
  constructor(container) {
    this.logger = container.get('logger');
    this.started = new Date();
  }

  async check(name, task) {
    try {
      await task();
      return [name, 'ok'];
    } catch (error) {
      this.logger.error('Health of ' + name + ': ' + error.message);
      return [name, 'failed'];
    }
  }

  /** A job is late when it missed two runs, or failed the last time. After a start, it gets the time to run once. */
  async checkJobs(now = new Date()) {
    const jobs = new Map((await db.get('jobs').find()).map((job) => [job.name, job]));
    return getSchedule().map(({ name, hours }) => {
      const { done, failed } = jobs.get(name) || {};
      const isLate = now - (done || this.started) > 2 * hours * HOUR + HOUR && now - this.started >= HOUR;
      return ['job_' + name, failed ? 'failed' : (isLate ? 'late' : 'ok')];
    });
  }

  async getState() {
    const database = await this.check('database', () => db.ping());
    const files = await this.check('files', async () => {
      await mkdir(config.upload.directory, { recursive: true });
      await access(config.upload.directory, constants.W_OK);
    });
    const jobs = database[1] === 'ok' ? await this.checkJobs() : [];
    const checks = Object.fromEntries([database, files, ...jobs]);
    return { status: Object.values(checks).every((state) => state === 'ok') ? 'ok' : 'failed', checks };
  }
}
