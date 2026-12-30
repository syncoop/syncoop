import { expect } from 'chai';
import { context } from '../setup.js';
import { api, createCondominium } from '../helpers.js';
import { createSCI, YEAR } from '../sci.js';
import { getBooks } from '../books.js';
import { fecColumns } from '../../services/fec.js';

const first = YEAR - 2;
function file(year, journal, debit, credit, amount = '120,50') {
  const date = year + '0101';
  const row = (code, dr, cr) => [journal, journal, 'A001', date, code, code, '', '', 'ref', date, 'Écriture', dr, cr, '', '', date, '', ''];
  return {
    name: '123456789FEC' + year + '1231.txt',
    content: [fecColumns, row(debit, amount, ''), row(credit, '', amount)].map(line => line.join('|')).join('\r\n')
  };
}

async function submit(c, files, options = {}, apply = false, token = c.admin.token) {
  const body = new FormData();
  for (const { name, content } of files) body.append('files', new Blob([content]), name);
  body.append('options', JSON.stringify(options));
  const response = await fetch(context.baseUrl + c.base + '/accounting/fec/' + (apply ? 'import' : 'preview'), {
    method: 'POST', headers: { Authorization: 'Bearer ' + token }, body
  });
  const text = await response.text();
  return { status: response.status, data: text.startsWith('{') ? JSON.parse(text) : text };
}

describe('Historical FECs', () => {
  if (process.env.TEST_VALIDATEFIN === '1') it('checks both public ValidateFin text FECs and reconciles every account', async () => {
    if (process.env.TEST_API_BASE) throw new Error('Use a disposable local database.');
    const { readFile } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { createHash } = await import('node:crypto');
    const { ObjectId } = await import('mongodb');
    const { SCI_REGION } = await import('../../services/scirules.js');
    async function sample(year, checksum) {
      const name = '123456782FEC' + year + '1231.txt';
      const content = await readFile(join(tmpdir(), 'syncoop-' + name));
      expect(createHash('sha256').update(content).digest('hex')).to.equal(checksum);
      return { name, content };
    }
    const good = await sample(2025, '97ad3ecb73bb6a67d4a92464aba7a606f9b6b1c44c043a95c0071a89bc76fc15');
    const bad = await sample(2024, '8cedc466cf5e49ee245f6e7f90bc88076c062a06a6baf896783f6d5cc6206853');
    const c = await createSCI({ regime: 'is', firstYear: 2026, company: { siren: '123456782' } });
    const books = getBooks(c);
    const rejected = (await submit(c, [bad])).data;
    expect(rejected.periods[0].issues.map(issue => issue.code)).to.include.members(['date', 'required', 'account', 'amount', 'unbalanced']);
    expect((await submit(c, [bad], { preview: rejected.preview }, true)).status).to.equal(422);
    expect(await books.get('/accounting/fec')).to.deep.equal([]);
    const initial = (await submit(c, [good])).data;
    expect(initial.periods[0]).to.include({ count: 51, debit: 13465600 });
    expect(initial.periods[0].issues).to.deep.equal([]);
    expect(initial.valid).to.equal(false);
    // Reproduce the external chart in this temporary SCI without altering the source file.
    const numbers = context.db.collection('accountingnumbers');
    const condo = new ObjectId(c.condo._id);
    const mapping = {};
    for (const { source, label, target } of initial.mapping) {
      if (target) continue;
      const [main, aux] = source.split('/');
      const parent = aux && initial.chart.find(item => item.code === main.slice(0, 3));
      const code = aux ? main.slice(0, 3) + '-' + aux : main;
      const nclass = { 1: 'advance', 2: 'asset', 4: 'thirdparty', 5: 'financial', 6: 'expense', 7: 'income' }[main[0]];
      const record = { condo, region: SCI_REGION, code, label, nclass };
      if (aux) record.parent = new ObjectId(parent._id);
      mapping[source] = (await numbers.insertOne(record)).insertedId;
    }
    const { data } = await submit(c, [good], { mapping });
    expect(data.valid, JSON.stringify(data.mapping.filter(m => !m.target))).to.equal(true);
    expect((await submit(c, [good], { mapping, preview: data.preview }, true)).status).to.equal(200);
    const [record] = await books.get('/accounting/fec');
    const entries = await books.getEntries(record.exercise);
    expect(entries).to.have.length(51);
    const splits = entries.flatMap(entry => entry.splits);
    expect(splits).to.have.length(130);
    const expected = {};
    for (const line of good.content.toString().trimEnd().split(/\r?\n/).slice(1)) {
      const fields = line.split('\t');
      const account = fields[4] + '/' + fields[6];
      expected[account] = (expected[account] || 0) + Number(fields[11].replace(',', '')) - Number(fields[12].replace(',', ''));
    }
    expect(data.mapping).to.have.length(15);
    for (const { source, target } of data.mapping) {
      const net = splits.filter(split => split.accountnumber === target).reduce((sum, split) => sum + Math.round(100 * (split.debit - split.credit)), 0);
      expect(net, source).to.equal(expected[source]);
    }
  });

  it('requires review when an auxiliary number belongs to another person', async () => {
    const c = await createCondominium();
    const source = file(first, 'AC', '601', '450');
    const { chart } = (await submit(c, [source])).data;
    const owner = chart.find(item => item.auxiliary && item.code.startsWith('450'));
    expect(owner).to.exist;
    source.content = source.content.replace('|450|450|||', '|450|450|' + owner.code + '|Autre personne|');
    const { data } = await submit(c, [source]);
    expect(data.valid).to.equal(false);
    expect(data.mapping.find(item => item.source === '450/' + owner.code).target).to.equal('');
    const mapping = { ['450/' + owner.code]: owner._id };
    expect((await submit(c, [source], { mapping })).data.valid).to.equal(true);
  });

  if (process.env.TEST_FEC_BROWSER === '1') it('imports and displays archived books in the browser', async function () {
    this.timeout(150000);
    const { withTestWebsite } = await import('../annexes.js');
    const { default: puppeteer } = await import('puppeteer');
    const { default: container } = await import('../../container.js');
    const c = await createCondominium();
    const user = await container.get('user').getById(c.admin._id);
    const session = container.get('authentication').createInternalSession({ ...user, language: 'fr' });
    await withTestWebsite(async origin => {
      const browser = await puppeteer.launch({ headless: true });
      const page = await browser.newPage();
      const click = async label => page.waitForFunction(value => {
        const button = [...document.querySelectorAll('button,[role=tab]')].find(el => !el.disabled && el.textContent.trim().toLowerCase() === value.toLowerCase());
        if (button) button.click();
        return !!button;
      }, { timeout: 10000 }, label);
      try {
        await page.evaluateOnNewDocument(value => {
          localStorage.setItem('user', JSON.stringify(value));
          localStorage.setItem('lang', 'fr');
        }, session);
        await page.goto(origin + '/condominium/' + c.condo._id + '/accounting', { waitUntil: 'networkidle0' });
        await click('États comptables');
        await click('Importer des FEC');
        await page.waitForSelector('.v-dialog input[type=file]:enabled');
        await page.evaluate(({ name, content }) => {
          const el = document.querySelector('.v-dialog input[type=file]');
          const data = new DataTransfer();
          data.items.add(new File([content], name, { type: 'text/plain' }));
          el.files = data.files;
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }, file(first, 'AC', '601', '401'));
        await click('Vérifier les fichiers');
        await page.waitForSelector('.v-dialog input[type=checkbox]:enabled', { timeout: 8000 });
        await page.$eval('.v-dialog input[type=checkbox]', el => el.click());
        await click('Importer');
        await page.waitForSelector('.v-dialog a[href$="/ledger"]', { timeout: 8000 });
        const links = await page.$$eval('.v-dialog a', els => els.map(el => el.href));
        expect(links).to.have.length(2);
        for (const url of links) {
          await page.goto(url, { waitUntil: 'networkidle0' });
          expect(await page.evaluate(() => document.body.innerText)).to.match(/120[,.]50/);
        }
      } catch (error) {
        console.log(page.url(), await page.evaluate(() => document.body.innerText.slice(-800)));
        throw error;
      } finally {
        await browser.close();
      }
    });
  });

  it('checks a previously archived successor and rejects changed files after preview', async () => {
    const c = await createSCI();
    const next = [file(first + 1, 'AN', '512010', '120000')];
    const { data } = await submit(c, next);
    expect((await submit(c, next, { preview: data.preview }, true)).status).to.equal(200);
    const wrong = [file(first, 'BQ', '512010', '706000', '120,49')];
    expect((await submit(c, wrong)).data.periods[0].issues.map(issue => issue.code)).to.include('opening');
    const previous = [file(first, 'BQ', '512010', '706000')];
    previous[0].content += '\r\n\r\n';
    const options = { preview: (await submit(c, previous)).data.preview };
    const changed = [file(first, 'VE', '512010', '706000')];
    expect((await submit(c, changed, options, true)).status).to.equal(422);
    expect((await submit(c, previous, options, true)).status).to.equal(200);
  });

  it('imports consecutive years in order, preserving the original and the live books', async () => {
    const c = await createSCI({ regime: 'is' });
    const books = getBooks(c);
    const years = await books.get('/accounting/exercises');
    const files = [file(first + 1, 'AN', '512010', '120000'), file(first, 'BQ', '512010', '706000')];
    const { data, status } = await submit(c, files);
    expect(status, JSON.stringify(data)).to.equal(200);
    expect(data.valid, JSON.stringify([data.mapping, data.periods])).to.equal(true);
    expect(data.periods[1]).to.include({ openingChecked: true, debit: 12050 });
    expect(await books.get('/accounting/fec')).to.deep.equal([]);
    expect((await submit(c, files, {}, true)).status).to.equal(422);
    const options = { preview: data.preview };
    const attempts = await Promise.all([submit(c, files, options, true), submit(c, files, options, true)]);
    expect(attempts.map(r => r.status).sort(), JSON.stringify(attempts)).to.deep.equal([200, 422]);
    const history = await books.get('/accounting/fec');
    expect(history).to.have.length(2);
    const imported = history.find(item => item.filename === files[1].name);
    expect(await books.get('/accounting/fec/' + imported.exercise + '/original')).to.equal(files[1].content);
    expect(await books.getBalances(imported.exercise)).to.deep.equal({ '512-01': -120.5, '706': 120.5 });
    const [entry] = await books.getEntries(imported.exercise);
    expect(entry.fec).to.deep.equal({ journal: 'BQ', number: 'A001', reference: 'ref' });
    expect(await books.get('/accounting/exercises')).to.deep.equal(years);
    expect((await submit(c, files)).data.valid).to.equal(false);
    expect((await submit(c, files, {}, false, c.associate.token)).status).to.equal(401);
    const other = await createSCI();
    expect((await api('GET', other.base + '/accounting/fec/' + imported.exercise + '/original', { token: other.admin.token })).status).to.equal(404);
  });

  it('rejects a wrong SIREN, a broken opening and a mixed valid/invalid batch without writes', async () => {
    const c = await createSCI();
    const previous = file(first, 'BQ', '512010', '706000');
    const opening = file(first + 1, 'AN', '512010', '120000', '121');
    const { data } = await submit(c, [previous, opening]);
    expect(data.periods[1].issues.map(issue => issue.code)).to.include('opening');
    expect((await submit(c, [previous, opening], { preview: data.preview }, true)).status).to.equal(422);
    const wrong = { ...opening, name: opening.name.replace('123456789', '987654321') };
    expect((await submit(c, [wrong])).data.periods[0].issues[0].code).to.equal('siren');
    expect((await submit(c, [file(YEAR, 'BQ', '512010', '706000')])).data.valid).to.equal(false);
    expect(await getBooks(c).get('/accounting/fec')).to.deep.equal([]);
  });

  it('maps external accounts and nonstandard filenames without creating accounts', async () => {
    const c = await createCondominium();
    const books = getBooks(c);
    const source = { ...file(first, 'AC', '601999', '401'), name: 'history.txt' };
    const initial = (await submit(c, [source])).data;
    expect(initial.valid).to.equal(false);
    const periods = { [initial.periods[0].hash]: { from: first + '-01-01', to: first + '-12-31' } };
    const incomplete = (await submit(c, [source], { periods })).data;
    expect(incomplete.valid).to.equal(false);
    const mapping = { '601999/': await books.getNumber('601') };
    const preview = (await submit(c, [source], { periods, mapping })).data;
    expect(preview.valid, JSON.stringify(preview.mapping)).to.equal(true);
    expect((await submit(c, [source], { periods, mapping, preview: preview.preview }, true)).status).to.equal(200);
    const [record] = await books.get('/accounting/fec');
    expect(await books.getBalances(record.exercise)).to.deep.equal({ 601: -120.5, 401: 120.5 });
    expect((await books.write('601', '401', 1, { exercise: record.exercise, body: { date: first + '-04-01' } })).status).to.equal(422);
  });
});
