// Run only with the disposable replica set from test/setup.js.
import { context } from './setup.js';
import { api, createCondominium, createUser, config } from './helpers.js';
import { expect } from 'chai';
import { monitorEventLoopDelay } from 'node:perf_hooks';

if (process.env.TEST_API_BASE || process.env.TEST_MONGODB_URI) throw new Error('Local disposable database required');

describe('Local load', function () {
  this.timeout(600000);
  it('reads 200 organisations with increasing concurrency', async () => {
    const seed = await createCondominium();
    const tenants = [];
    for (let group = 0; group < 20; group++) {
      const { token } = await createUser();
      for (let i = 0; i < 10; i++) {
        const name = 'Organisation ' + tenants.length;
        const hoa = await api('POST', '/hoa', { token, body: { name, address: seed.hoa.address, processing: config.legal.processing } });
        expect(hoa.status).to.equal(200);
        tenants.push({ token, path: '/hoa/' + hoa.data._id, name });
      }
    }
    const hoa = context.db.collection('hoas');
    const { _id } = await hoa.findOne({ name: tenants[0].name });
    const { executionStats } = await hoa.find({ _id }).explain('executionStats');
    const { totalKeysExamined, totalDocsExamined } = executionStats;
    console.log({ totalKeysExamined, totalDocsExamined });
    expect(totalDocsExamined).to.equal(1);
    for (const concurrency of [1, 10, 25, 50, 100]) {
      const delays = monitorEventLoopDelay();
      delays.enable();
      const times = [];
      const cpu = process.cpuUsage();
      const start = performance.now();
      let next = 0, errors = 0;
      await Promise.all(Array.from({ length: concurrency }, async () => {
        while (next < 1000) {
          const { token, path, name } = tenants[next++ * 31 % tenants.length];
          const before = performance.now();
          const { status, data } = await api('GET', path, { token });
          if (status !== 200 || data.name !== name) errors++;
          times.push(performance.now() - before);
        }
      }));
      delays.disable();
      const rps = Math.round(times.length * 1000 / (performance.now() - start));
      times.sort((a, b) => a - b);
      const { user, system } = process.cpuUsage(cpu);
      console.log({ concurrency, errors, rps, cpuMs: Math.round((user + system) / 1000), ms: [499, 949, 989].map(i => Math.round(times[i])), loopP95: Math.round(delays.percentile(95) / 1e6), rssMiB: Math.round(process.memoryUsage().rss / 1048576) });
      expect(errors).to.equal(0);
    }
  });

  it('renders 100 synthetic statements with four workers', async () => {
    const { default: container } = await import('../container.js');
    const renderer = container.get('document');
    const durations = [];
    const start = performance.now();
    await Promise.all(Array.from({ length: 4 }, async (_, worker) => {
      for (let i = 0; i < 25; i++) {
        const before = performance.now();
        const rows = Array.from({ length: 100 }, (_, n) => '<tr><td>Lot ' + n + '</td><td>100 EUR</td></tr>').join('');
        const pdf = await renderer.renderPDF('<h1>Statement ' + worker + '-' + i + '</h1><table>' + rows + '</table>');
        expect(pdf.subarray(0, 5).toString()).to.equal('%PDF-');
        durations.push(performance.now() - before);
      }
    }));
    durations.sort((a, b) => a - b);
    console.log({ pdf: durations.length, elapsedMs: Math.round(performance.now() - start), p95Ms: Math.round(durations[94]) });
  });
});
