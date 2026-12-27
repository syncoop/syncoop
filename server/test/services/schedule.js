import { expect } from 'chai';
import { context } from '../setup.js';

describe('Schedule of the jobs', () => {
  let getDelay;
  const now = Date.parse('2026-12-26T12:00:00Z');
  const ago = (hours) => new Date(now - hours * 3600000);

  // The configuration needs the environment of the tests
  before(async () => {
    ({ getDelay } = await import('../../jobs/schedule.js'));
  });

  it('Should go on from the last run after a restart', () => {
    expect(getDelay({ started: new Date(now) }, 24, now) / 3600000).to.equal(24);
    expect(getDelay({ started: ago(100), done: ago(20) }, 24, now) / 3600000).to.equal(4);
    // Late: soon, but not before the server is ready
    expect(getDelay({ started: ago(2) }, 1, now)).to.equal(60000);
    expect(getDelay({ done: ago(30) }, 24, now)).to.equal(60000);
    // The clock was changed
    expect(getDelay({ done: ago(-500) }, 24, now) / 3600000).to.equal(24);
  });

  it('Should run a job once at a time, and remember its failure', async () => {
    const { runJob } = await import('../../jobs/run.js');
    const { default: HealthService } = await import('../../services/HealthService.js');
    const find = () => context.db.collection('jobs').findOne({ name: 'bank' });
    const getHealth = async () => Object.fromEntries(await new HealthService({ get: () => undefined }).checkJobs()).job_bank;
    let count = 0;
    const slow = () => runJob('bank', async () => {
      count++;
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    await Promise.all([slow(), slow()]);
    expect(count).to.equal(1);
    await runJob('bank', () => { throw new Error('No answer'); });
    expect(await find()).to.include({ error: 'No answer' }).and.include.keys('done', 'failed');
    expect(await getHealth()).to.equal('failed');
    await slow();
    expect(await find()).not.to.have.any.keys('failed', 'error');
    expect(await getHealth()).to.equal('ok');
  });
});
