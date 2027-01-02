// Use the built application in a real browser, with its own database: every page is opened, and the main actions are done with the mouse and the keyboard.
// Usage: npm run test:browser -- [folder for the screenshots and the documents] [condominium|company|example|captures|guides|tours|firststeps|auth: only this part]
import { execFileSync, spawn } from 'node:child_process';
import { createCipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { MongoClient, ObjectId } from 'mongodb';
import puppeteer from 'puppeteer';
import { createInvoicePDF, drawInvoice } from '../test/invoicefile.js';
import { getCode, getCounter } from '../services/totp.js';
import { getHalfYear, getNextHalfYear } from '../services/legalrates.js';

// Fixtures use UTC calendar days. Keep the runner, API and browser on the same
// day, including the hours when Paris has already crossed midnight.
process.env.TZ = 'UTC';
const server = path.resolve(import.meta.dirname, '..');
const client = path.resolve(server, '../client');
const output = process.argv[2] && path.resolve(process.argv[2]);
const only = process.argv[3];
const data = mkdtempSync(path.join(tmpdir(), 'syncoop-browser-'));
const [DB_PORT, API_PORT, WEB_PORT, MAIL_PORT] = [27317, 4300, 8380, 2525];
const API = 'http://localhost:' + API_PORT;
const WEB = 'http://localhost:' + WEB_PORT;
const env = {
  ...(only === 'agency' && { PLAN_FREE_UNITS: '5', PLAN_INCLUDED_UNITS: '15', PLAN_PRICE_UNIT: '6', PLAN_TRIAL_DAYS: '30',
    PLAN_PRO_INCLUDED_UNITS: '50', PLAN_PRO_PRICE_LOT: '2', PLAN_PRO_PRICE_SYNDIC: '10', PLAN_PRO_TRIAL_DAYS: '14' }),
  ...process.env, NODE_ENV: 'test', TIME_ZONE: 'UTC', PORT: String(API_PORT), TOKEN_SECRET: 'only-for-this-test', MONGODB_URI: 'mongodb://127.0.0.1:' + DB_PORT + '/syncoop', WEBSITE_ROOT: WEB, PDF_ROOT: WEB, UPLOAD_DIRECTORY: path.join(data, 'uploads'),
  VITE_API_BASE: API, SMTP_HOST: '127.0.0.1', SMTP_PORT: String(MAIL_PORT), SMTP_USER: '', EMAIL_FROM: 'syncoop@example.com', LIMIT_ATTEMPTS: 'false',
  MCP: 'true', RENT_INDEXES: 'false', CHARGE_PAYMENTS: 'true', PLAN_PRICE: '100', PLAN_PRICE_PERSON: '15', PLAN_PRO_PRICE: '200', PLAN_PRO_PRICE_ENTITY: '20', PLAN_MAIL_PROVIDER: 'mysendingbox', PLAN_MAIL_KEY: 'test_1', PLAN_LETTER_PRICE: '10', PLAN_SIGN_PROVIDER: 'yousign', PLAN_SIGN_KEY: 'test_1', PLAN_SIGN_TEST: 'true', PLAN_IBAN: 'FR7630006000011234567890189', PLAN_SELLER_NAME: 'Exploitant du Test', PLAN_SELLER_ADDRESS: '1 rue du Test\n67000 Strasbourg', PLAN_SELLER_SIREN: '552100554', PLAN_SELLER_VAT: 'FR96552100554'
};
const PASSWORD = 'long-password-1';
const address = { street: '1 rue du Test', city: 'Strasbourg', postalcode: '67000', country: 'FR' };
const DAY = 86400000;
const YEAR = new Date().getUTCFullYear();
const day = (offset) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const wait = (delay) => new Promise((resolve) => setTimeout(resolve, delay));
const processes = [];
const problems = [];
const emails = [];
/** Only what is needed to receive the emails of the server. */
const mailbox = net.createServer((socket) => {
  let text = '';
  let content = false;
  const answer = (line) => socket.write(line + '\r\n');
  socket.on('error', () => undefined);
  answer('220 test');
  socket.on('data', (chunk) => {
    text += chunk.toString('latin1');
    for (let end; (end = text.indexOf(content ? '\r\n.\r\n' : '\r\n')) >= 0;) {
      const part = text.slice(0, end);
      text = text.slice(end + (content ? 5 : 2));
      if (content) {
        emails.push(part.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, code) => String.fromCharCode(parseInt(code, 16))));
        content = false;
        answer('250 ok');
      } else if (/^DATA/i.test(part)) {
        content = true;
        answer('354 go');
      } else if (/^QUIT/i.test(part)) {
        answer('221 bye');
        socket.end();
      } else {
        answer('250 ok');
      }
    }
  });
});
let browser;
let db;

function start(cwd, ...args) {
  const log = openSync(path.join(data, processes.length + '.log'), 'w');
  const child = spawn(process.execPath, args, { cwd, env, stdio: ['ignore', log, log] });
  processes.push(child);
  return child;
}
const ended = (child) => new Promise((resolve) => child.on('exit', resolve));

async function waitForPort(port) {
  for (const end = Date.now() + 60000; Date.now() < end; await wait(150)) {
    for (const host of ['127.0.0.1', '::1']) {
      const open = await new Promise((resolve) => {
        const socket = net.connect(port, host, () => { socket.destroy(); resolve(true); });
        socket.on('error', () => resolve(false));
      });
      if (open) {
        return;
      }
    }
  }
  throw new Error('Nothing listens on port ' + port);
}

const api = (token) => async (method, url, body) => {
  const response = await fetch(API + url, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) }, body: body && JSON.stringify(body) });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(method + ' ' + url + ' ' + response.status + ' ' + text.slice(0, 300));
  }
  return text ? JSON.parse(text) : undefined;
};

/** A page with the actions of a user. The fields and the buttons are found by what is written on them. */
async function openPage(session = undefined) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.emulateTimezone('UTC');
  page.setDefaultTimeout(20000);
  await page.setViewport({ width: 1400, height: 1000 });
  const report = (text) => problems.push(new URL(page.url()).pathname + ': ' + text);
  page.on('pageerror', (error) => report(String(error).slice(0, 300)));
  page.on('response', (response) => response.status() >= 400 && report('HTTP ' + response.status() + ' ' + response.url()));
  page.on('console', (message) => ['error', 'warn'].includes(message.type()) && !/Failed to load resource|Invalid keyframe/.test(message.text()) && report(message.text().slice(0, 300)));
  await page.evaluateOnNewDocument(() => localStorage.setItem('lang', 'fr'));
  if (session) {
    await page.evaluateOnNewDocument((value) => localStorage.setItem('user', value), session);
  }
  const settle = async () => {
    await wait(250);
    await page.waitForNetworkIdle({ idleTime: 250, timeout: 60000 });
    await wait(150);
    if (only !== 'tours' && await page.$('dialog[open] #tour-title')) await page.keyboard.press('Escape');
  };
  /** What a person would call a broken page: no text can tell it. */
  const checkLayout = async () => {
    const found = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      const list = document.documentElement.scrollWidth > width + 2 ? ['the page is wider than the screen'] : [];
      const isShown = (element) => element.offsetParent && getComputedStyle(element).visibility !== 'hidden' && element.getBoundingClientRect().width > 0;
      const bar = document.querySelector('.v-app-bar')?.getBoundingClientRect();
      const buttons = [...document.querySelectorAll('.v-app-bar .v-btn')].filter(isShown);
      if (document.querySelector('.app-bar') && buttons.length === 0) {
        list.push('the bar has no button');
      }
      for (const { left, right, top, bottom } of buttons.map((button) => button.getBoundingClientRect())) {
        if (left < 0 || right > width + 2 || top < bar.top || bottom > bar.bottom + 1) {
          list.push('a button of the bar is outside of it');
        }
      }
      const texts = '.v-btn__content, .v-card-title, .v-card-subtitle, .v-card-text, .v-list-item-title, .v-tab, .v-chip__content, h1, h2, h3, h4, p';
      // What is still sliding in or out is outside of the screen for a moment
      const isMoving = (element) => element.closest('[class*="-enter-active"], [class*="-leave-active"]');
      for (const element of [...document.querySelectorAll(texts)].filter((element) => isShown(element) && !isMoving(element))) {
        const { right } = element.getBoundingClientRect();
        const cut = element.scrollWidth > element.clientWidth + 2 && getComputedStyle(element).overflowX === 'hidden';
        // The tables, the tabs and the closed menu have their own scrolling
        if (cut || (right > width + 2 && !element.closest('.v-table__wrapper, .v-slide-group, .v-navigation-drawer'))) {
          list.push('cut text: ' + element.innerText.trim().slice(0, 60));
        }
      }
      return [...new Set(list)];
    });
    found.forEach((text) => report('layout: ' + text));
  };
  const find = async (script, what, ...args) => {
    for (const end = Date.now() + 8000; Date.now() < end; await wait(100)) {
      const element = (await page.evaluateHandle(script, ...args)).asElement();
      if (element) {
        return element;
      }
    }
    await actions.shot('failure-' + Date.now());
    throw new Error('Cannot find ' + what + ' on ' + page.url());
  };
  const actions = {
    page,
    shot: async (name) => {
      await checkLayout();
      if (output) {
        await page.screenshot({ path: path.join(output, name + '.png') });
      }
    },
    go: async (url) => {
      await page.evaluate((url) => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(url).then(() => undefined), url);
      await settle();
      await checkLayout();
    },
    press: async (text, ready = settle) => {
      const element = await find((text) => [...document.querySelectorAll('button, .v-btn, .v-tab, .v-navigation-drawer a')].filter((item) => (item.innerText.trim().toLowerCase() === text.toLowerCase() || item.title === text) && item.offsetParent && !item.disabled).pop(), 'the button or link ' + text, text);
      await element.evaluate((item) => item.click());
      await ready();
    },
    fill: async (label, value) => {
      const element = await find((label) => [...document.querySelectorAll('.v-input')].filter((item) => item.offsetParent && [...item.querySelectorAll('label')].some((other) => other.innerText.trim() === label)).pop()?.querySelector('input, textarea'), 'the field ' + label, label);
      await element.evaluate((item) => item.select());
      await element.type(String(value));
      await page.keyboard.press('Tab');
    },
    upload: async (label, file) => (await find((label) => [...document.querySelectorAll('.v-file-input')].filter((item) => item.innerText.includes(label)).pop()?.querySelector('input[type=file]'), 'the file ' + label, label)).uploadFile(file),
    pick: async (label, option) => {
      const field = await find((label) => [...document.querySelectorAll('.v-select, .v-autocomplete')].filter((item) => item.offsetParent && [...item.querySelectorAll('label')].some((other) => other.innerText.trim() === label)).pop()?.querySelector('.v-field'), 'the list ' + label, label);
      await field.click();
      const item = await find((option) => {
        const items = [...document.querySelectorAll('.v-overlay .v-list-item')].filter((other) => other.offsetParent);
        const found = items.find((other) => other.innerText.trim().includes(option));
        if (!found && items.length > 0) {
          items.at(-1).closest('.v-list').scrollTop += 200;
        }
        return found;
      }, 'the choice ' + option, option);
      await item.evaluate((other) => other.click());
      await settle();
    },
    text: () => page.$eval('main', (main) => main.innerText.replace(/\s+/g, ' ')),
    expect: async (text) => {
      for (const end = Date.now() + 8000; Date.now() < end; await wait(100)) {
        if ((await page.$eval('body', (body) => body.innerText.replace(/\s+/g, ' '))).toLowerCase().includes(text.toLowerCase())) {
          return;
        }
      }
      await actions.shot('failure-' + Date.now());
      throw new Error('"' + text + '" is not on ' + page.url() + ': ' + (await actions.text()).slice(0, 600));
    }
  };
  await page.goto(WEB + '/home', { waitUntil: 'load', timeout: 90000 });
  return actions;
}

/** Run an action which creates a document in a condominium, and keep it. */
async function keepDocument(condoid, name, action) {
  const folder = path.join(env.UPLOAD_DIRECTORY, condoid);
  const getDocuments = () => (existsSync(folder) ? readdirSync(folder).filter((file) => file.endsWith('.pdf')) : []);
  const before = getDocuments();
  await action();
  for (const end = Date.now() + 30000; Date.now() < end; await wait(200)) {
    const created = getDocuments().find((file) => !before.includes(file));
    if (created) {
      await wait(300);
      if (!readFileSync(path.join(folder, created)).subarray(0, 5).equals(Buffer.from('%PDF-'))) {
        throw new Error(name + ' is not a PDF document');
      }
      if (output) {
        copyFileSync(path.join(folder, created), path.join(output, name + '.pdf'));
      }
      return;
    }
  }
  throw new Error('The document ' + name + ' was not created');
}

async function archiveMaintenanceDocument(user, condoid, name) {
  await user.press('Créer le document');
  await user.press('Aperçu PDF');
  await keepDocument(condoid, name, () => user.press('Créer et archiver en privé'));
}

/** The file which is only downloaded, then the same one in the documents. */
async function printStatements(user, condoid, name, button) {
  const answer = user.page.waitForResponse((response) => response.request().method() === 'GET' && response.url().endsWith('/statements/file'), { timeout: 30000 });
  await user.press('Télécharger le PDF');
  const { status, type } = await answer.then((response) => ({ status: response.status(), type: response.headers()['content-type'] }));
  if (status !== 200 || !type.startsWith('application/pdf')) {
    throw new Error('The statements are not downloaded: ' + status + ' ' + type);
  }
  await keepDocument(condoid, name, () => user.press(button));
}

async function step(name, action) {
  const time = Date.now();
  let state = 'ok';
  try {
    await action();
  } catch (error) {
    // The next steps can still be useful
    problems.push(name + ': ' + error.stack.split('\n').filter((line) => !line.includes('node:') && !line.includes('node_modules')).join('\n'));
    state = 'FAILED';
  }
  console.log(state + ' ' + name + ' (' + ((Date.now() - time) / 1000).toFixed(1) + ' s)');
}

// Record only JSON reads of the local test entities. Never record login, headers or a production API.
async function exportExamples() {
  const session = await api()('POST', '/auth/login', { username: 'admin', password: 'admin' });
  for (const [slug, name] of [['copropriete', 'Résidence des Lilas'], ['sci', 'SCI du Rhin'], ['location', 'Locations de Chloé']]) {
    const { _id } = await db.collection('condominiums').findOne({ name });
    const base = '/condominium/' + _id + '/';
    const user = await openPage(JSON.stringify(session));
    const data = {};
    const pending = [];
    user.page.on('response', response => {
      const url = new URL(response.url());
      if (url.origin !== API || !url.pathname.startsWith(base) || response.request().method() !== 'GET' ||
          response.status() !== 200 || !response.headers()['content-type']?.includes('application/json')) return;
      pending.push(response.json().then(body => {
        if (url.pathname === base + 'properties') body.refs.permissions = ['read', 'audit'];
        data[url.pathname + url.search] = body;
      }));
    });
    const pages = ['dashboard', 'accounting', 'document', 'meeting', 'details', 'expenses', 'fundraisings'];
    if (slug === 'copropriete') {
      pages.push('worksfund', 'logbook', 'suppliers', 'visits', 'worksplan', 'meters');
      for (const a of await db.collection('assemblies').find({ condo: _id }).toArray()) pages.push('meeting/' + a._id);
    } else {
      pages.push('rentals', 'seasonal', 'operations', 'result', 'deadlines');
    }
    for (const view of pages) {
      console.log(slug, view);
      await user.go(base + view);
      await wait(250);
    }
    await Promise.all(pending);
    const get = api(session.accessToken);
    const read = async key => (data[base + key] = await get('GET', base + key));
    const categories = await get('GET', '/expense/categories?region=' + data[base + 'properties?withRefs=true'].region);
    const files = {};
    for (const doc of data[base + 'document']) {
      if (doc.filetype !== 'pdf') continue;
      const key = 'document/' + doc._id;
      await read(key);
      const response = await fetch(API + base + key + '/download', { headers: { Authorization: 'Bearer ' + session.accessToken } });
      if (!response.ok) throw new Error('Missing example PDF');
      files[base + key + '/download'] = Buffer.from(await response.arrayBuffer()).toString('base64');
      pages.push(key);
    }
    for (const key of ['document/categories', 'estatesets', 'sharekeys', 'expense-reviews', 'fundings', 'worksfund']) {
      if (slug === 'copropriete' || ['document/categories', 'sharekeys'].includes(key)) await read(key);
    }
    if (slug !== 'copropriete') {
      for (const view of ['assets', 'vat', 'profitability/' + YEAR, ...(slug === 'location' ? ['income/' + YEAR, 'furnished/' + YEAR, 'gains'] : [])]) {
        await read('sci/' + view);
      }
      for (const exercise of data[base + 'accounting/exercises']) {
        await read('accounting/exercise/' + exercise._id + '/statements');
        await read('sci/statements/' + exercise._id + '/forms');
      }
    }
    for (const lease of data[base + 'sci/leases'] || []) {
      await read('sci/lease/' + lease._id + '/letters');
      await read('sci/lease/' + lease._id + '/inspections');
      await read('sci/lease/' + lease._id);
      pages.push('lease/' + lease._id);
    }
    for (const item of data[base + 'meeting/assemblies']) {
      const key = 'meeting/assembly/' + item._id + '/papers';
      const papers = await read(key);
      for (const doc of papers.documents.filter(d => d.chosen)) {
        const file = files[base + 'document/' + doc._id + '/download'];
        if (file) files[base + key + '/' + doc._id] = file;
      }
      await read('guide/assembly/' + item._id);
    }
    const account = data[base + 'properties?withRefs=true'].refs.account;
    if (account) {
      const link = 'accounting/exercise/' + account.exercise + '/account/' + account._id;
      await user.go(base + link);
      await wait(400);
      pages.push(link);
    }
    await Promise.all(pending);
    const json = JSON.stringify({ id: _id, pages, data, categories, files });
    if (json.includes(session.accessToken) || /"(accessToken|password|tokenSecret|refreshToken)":/i.test(json)) throw new Error('Unexpected credential');
    writeFileSync(path.join(output, slug + '.json'), json + '\n');
    await user.page.browserContext().close();
  }
}

async function captureGuides() {
  if (!output) throw new Error('Provide an output directory');
  const session = await api()('POST', '/auth/login', { username: 'admin', password: 'admin' });
  const call = api(session.accessToken);
  const user = await openPage(JSON.stringify(session));
  const { page } = user;
  await page.setViewport({ width: 1440, height: 970 });
  const capture = async (name, route, prepare) => {
    try {
      await user.go(route);
      if (prepare) await prepare();
      await page.evaluate(() => document.fonts.ready);
      await wait(750);
      const text = await page.$eval('main', el => el.innerText.replace(/\s+/g, ' '));
      console.log(name, text.slice(0, 115), text.slice(-60));
      const frame = name === 'location-payouts' ? (await page.$$('main table')).at(-1) : page;
      await frame.screenshot({ path: path.join(output, name + '.webp'), quality: 90 });
    } catch (error) { problems.push(name + ': ' + error.message); }
  };
  const condo = await db.collection('condominiums').findOne({ name: 'Résidence des Lilas' });
  const sci = await db.collection('condominiums').findOne({ name: 'SCI du Rhin' });
  const owner = await db.collection('condominiums').findOne({ name: 'Locations de Chloé' });
  const base = '/condominium/' + condo._id;
  const rental = '/condominium/' + owner._id;
  const meeting = await db.collection('assemblies').findOne({ condo: condo._id });
  const fund = (await call('GET', base + '/fundraisings')).find(f => f.state === 'published');
  const lease = (await call('GET', rental + '/sci/leases')).find(l => l.kind === 'furnished');
  await capture('copro-lots', base + '/details');
  await capture('copro-expenses', base + '/expenses');
  await capture('copro-calls', base + '/worksfund?call=' + fund._id, () => user.press('Quotes-parts'));
  await capture('copro-papers', base + '/meeting/' + meeting._id, () => user.press('Pièces justificatives'));
  await capture('copro-documents', base + '/document');
  await capture('sci-results', '/condominium/' + sci._id + '/result?tab=accounts');
  await capture('sci-operations', '/condominium/' + sci._id + '/operations', async () => {
    await page.click('main .v-select .v-field');
    await page.waitForSelector('.v-overlay--active .v-list-item');
    await page.evaluate(year => [...document.querySelectorAll('.v-overlay--active .v-list-item')].find(item => item.innerText.trim() === year).click(), String(YEAR - 1));
    await user.expect('Loyer boutique');
  });
  await capture('location-lease', rental + '/lease/' + lease._id);
  await capture('location-furnished', rental + '/result?tab=furnished');
  await capture('location-assets', rental + '/result?tab=assets');
  await capture('location-payouts', rental + '/seasonal', async () => {
    await user.expect('Booking');
    await user.expect('953,00');
  });
  for (const [title, offset, done] of [['Contrôle des accès', -28, true], ['Inspection de la toiture', -7, true], ['Suivi de l’infiltration', 12, false]]) {
    await call('POST', '/hoa/' + condo.hoa + '/visits/' + condo._id + '/record', {
      kind: 'visit', condo: String(condo._id), title, date: day(offset), done,
      checks: [{ label: title, ok: offset === -28 }]
    });
  }
  await capture('copro-visits', base + '/visits', async () => {
    await user.expect('Inspection de la toiture');
    await page.evaluate(() => [...document.querySelectorAll('main .v-list-item')].find(item => item.innerText.includes('Inspection de la toiture')).click());
  });
  await user.page.browserContext().close();
}

async function captureExamples() {
  if (!output) throw new Error('Provide an output directory');
  mkdirSync(output, { recursive: true });
  const session = await api()('POST', '/auth/login', { username: 'admin', password: 'admin' });
  const user = await openPage(JSON.stringify(session));
  await user.page.setViewport({ width: 1440, height: 970 });
  for (const [name, pages] of [
    ['Résidence des Lilas', ['dashboard', 'accounting', 'meeting']],
    ['SCI du Rhin', ['dashboard', 'accounting', 'rentals']],
    ['Locations de Chloé', ['dashboard', 'rentals', 'seasonal']]
  ]) {
    const { _id } = await db.collection('condominiums').findOne({ name });
    const prefix = name.startsWith('SCI') ? 'sci' : name.startsWith('Locations') ? 'location' : 'copro';
    for (const view of pages) {
      const route = view === 'meeting' ? 'meeting/' + (await db.collection('assemblies').findOne({ condo: _id }))._id : view;
      await user.go('/condominium/' + _id + '/' + route);
      await user.page.evaluate(() => document.fonts.ready);
      await wait(800);
      console.log(prefix, view, (await user.text()).slice(-100));
      await user.page.screenshot({ path: path.join(output, prefix + '-' + view + '.webp'), quality: 88 });
    }
  }
}

/** The example of the development: the accounts and the supporting documents of the annual assemblies. */
async function useExample() {
  const open = async (username, password) => {
    const session = await api()('POST', '/auth/login', { username, password });
    return { user: await openPage(JSON.stringify(session)), call: api(session.accessToken) };
  };
  const find = (name) => db.collection('condominiums').findOne({ name }).then(({ _id }) => String(_id));

  await step('example: accounts in the convening letters', async () => {
    const condo = await find('Résidence des Lilas');
    const base = '/condominium/' + condo;
    const { user } = await open('admin', 'admin');
    const { _id } = await db.collection('assemblies').findOne({ condo: new ObjectId(condo) });
    await user.go(base + '/dashboard');
    await user.shot('example-dashboard');
    await user.go(base + '/meeting/' + _id);
    await user.press('Pièces justificatives');
    await user.expect('Partagées actuellement : 3.');
    await user.expect('Énergies Kléber');
    await user.shot('assembly-papers');
    await user.press('Partager la sélection (3)');
    await user.press('Générer les convocations');
    await user.expect("Joindre les comptes de l'exercice");
    await user.shot('convocation-accounts');
    await keepDocument(condo, 'convocation-accounts', () => user.press('Générer les convocations'));
    await user.go(base + '/meeting/' + _id);
    await user.press('Étapes');
    await user.shot('assembly-steps-accounts');
    await user.page.browserContext().close();
  });

  await step('example: track draft and published calls', async () => {
    const base = '/condominium/' + await find('Résidence des Lilas');
    const { user, call } = await open('admin', 'admin');
    const fund = (await call('GET', base + '/budgets')).find(row => row.type === 'worksfund');
    const draft = await call('POST', base + '/fundraising', { label: 'Cotisation annuelle', budgets: [fund._id], splits: 1 });
    try {
      await user.go(base + '/worksfund');
      await user.expect('Cotisation annuelle');
      await user.expect('Brouillon');
      const tiles = await user.page.$$eval('main .v-card-text', cards => cards.map(card => card.innerText.replace(/\s+/g, ' ').trim()));
      for (const expected of ['Cotisations prévues 500,00', 'Cotisations appelées 0,00', 'Reste à encaisser 0,00']) {
        if (!tiles.some(tile => tile.startsWith(expected))) throw new Error('Missing tile: ' + expected + ' in ' + tiles.join(', '));
      }
      await user.go(base + '/fundraising/' + draft._id);
      await user.press('Suivre l’appel');
      await user.expect('Cotisation annuelle');
      await user.expect('500,00');
      await user.press('Quotes-parts');
      await user.expect('225,00');
      await user.go(base + '/fundraisings');
      const regular = (await call('GET', base + '/fundraisings')).find(row => row.state === 'published');
      await user.page.click('main a[href="' + base + '/worksfund?call=' + regular._id + '"]');
      await user.expect(regular.label);
      await user.expect('Reste à encaisser');
      await user.shot('call-tracking');
    } finally {
      await call('DELETE', base + '/fundraising/' + draft._id);
      await user.page.browserContext().close();
    }
  });

  await step('example: supporting documents for a co-owner', async () => {
    const condo = await find('Résidence des Lilas');
    const { user } = await open('alice', 'demo');
    const { _id } = await db.collection('assemblies').findOne({ condo: new ObjectId(condo) });
    await user.go('/condominium/' + condo + '/dashboard');
    // The money of the bank account, then only their own estate with its balance
    if (!/\+3[^\d-]?240,00€/.test(await user.text())) {
      throw new Error('The money of the condominium is not on the dashboard');
    }
    await user.expect('Lot n° 1');
    const lots = await user.page.$$eval('main .link-card', cards => cards
      .filter(card => card.querySelector('.mdi-door')).map(card => card.innerText));
    if (lots.length !== 1 || !lots[0].includes('-81,00€')) {
      throw new Error('Unexpected lots or balance for Alice: ' + JSON.stringify(lots));
    }
    await user.shot('example-coowner');
    await user.go('/condominium/' + condo + '/meeting/' + _id);
    await user.press('Pièces justificatives');
    await user.expect("jusqu'à la fin de l'assemblée");
    await user.expect('Électricité du Rhin');
    await user.shot('assembly-papers-coowner');
    await user.press('Ouvrir la facture');
    await user.page.browserContext().close();
  });

  await step('example: assembly signed on paper, then on a screen', async () => {
    const condo = await find('Résidence des Lilas');
    const base = '/condominium/' + condo;
    const { user, call } = await open('admin', 'admin');
    const { user: bob } = await open('bruno', 'demo');
    const meetings = base + '/meeting/assembly';
    const { _id } = await call('POST', meetings, { label: 'Assemblée du jour', type: 'extraordinary', date: new Date().toISOString(), place: 'Salle des fêtes' });
    for (const [label, majority] of [['Travaux de toiture', 'absolute'], ['Choix de la couleur de la façade', 'simple']]) {
      await call('POST', meetings + '/' + _id + '/agenda/create', { level: 0, label, description: 'Vote sur : ' + label, majority, state: 'opened' });
    }
    await call('PUT', meetings + '/' + _id + '/state', { state: 'published' });
    const page = base + '/meeting/' + _id;
    const draw = async (target) => {
      const canvas = await target.page.waitForSelector('.signature-pad canvas', { visible: true });
      await wait(400);
      const box = await canvas.boundingBox();
      await target.page.mouse.move(box.x + 80, box.y + 100);
      await target.page.mouse.down();
      for (let index = 0; index <= 30; index++) {
        await target.page.mouse.move(box.x + 80 + index * 11, box.y + 100 + 60 * Math.sin(index / 2) * (1 - index / 40));
      }
      await target.page.mouse.up();
    };
    const agree = async (target) => {
      await (await target.page.$$('main input[type=checkbox], .v-dialog input[type=checkbox]')).at(-1).evaluate((box) => box.click());
      await wait(200);
    };

    // On paper
    await user.go(page);
    await user.press('Feuille de présence');
    await user.shot('sheet-choice');
    await keepDocument(condo, 'sheet-paper', () => user.press('Générer la feuille'));
    // Only the reference: the other choice is tried with the same assembly
    await db.collection('assemblies').updateOne({ _id: new ObjectId(_id) }, { $unset: { attendancesheet: '' } });

    // On a screen: at the door, then on their own device
    await user.go(base + '/dashboard');
    await user.go(page);
    await user.press('Feuille de présence');
    await user.page.evaluate(() => [...document.querySelectorAll('.v-dialog input[type=radio]')].at(-1).click());
    await user.press('Signer sur un écran');
    await user.expect('0 signatures sur 3');
    await user.press('Signer');
    await draw(user);
    await user.shot('sheet-pad');
    await user.press('Signer');
    await user.expect('1 signatures sur 3');
    await call('PUT', meetings + '/' + _id + '/state', { state: 'opened' });
    await bob.go(page);
    await bob.press('Signer la feuille de présence');
    await draw(bob);
    await bob.shot('sheet-own');
    await bob.press('Signer');
    const { participants, agenda } = await call('GET', meetings + '/' + _id);
    for (const { code } of participants.filter(({ attend }) => attend)) {
      for (const [index, item] of agenda.entries()) {
        await call('POST', meetings + '/' + _id + '/participant/' + code + '/vote/' + item._id, { vote: index === 0 ? 'voted' : 'refused' });
      }
    }
    await call('PUT', meetings + '/' + _id + '/state', { state: 'closed' });
    await user.go(base + '/dashboard');
    await user.go(page);
    await user.press('Feuille de présence');
    await user.expect('2 signatures sur 2');
    await user.shot('sheet-screen');
    await user.press('Certifier la feuille');
    await user.fill('Président de séance', 'Alice Martin');
    await draw(user);
    await keepDocument(condo, 'sheet-signed', () => user.press('Signer'));
    await user.expect("Voir l'actuelle");

    // The minutes: a name of the list, and another one
    await user.press('Générer le procès-verbal');
    await (await user.page.waitForSelector('.v-dialog .v-combobox .v-field', { visible: true })).click();
    await wait(500);
    await user.shot('minutes-names');
    await user.page.evaluate(() => [...document.querySelectorAll('.v-overlay .v-list-item')].find((item) => item.offsetParent).click());
    await user.fill('Secrétaire', 'Paul Autre');
    await user.shot('minutes-dialog');
    await keepDocument(condo, 'minutes', () => user.press('Générer le procès-verbal'));
    await user.expect('Signataires');
    await user.shot('signature-dialog');
    await user.press('Commencer');
    await user.expect('Signer sur cet appareil');
    await user.shot('signature-requests');
    for (let count = 0; count < 2; count++) {
      await user.press('Signer sur cet appareil');
      await draw(user);
      await agree(user);
      await user.press('Signer');
      await wait(500);
    }
    await user.expect("sur l'appareil de");
    await user.expect('Document original');
    await user.shot('signature-done');
    const { minutes } = await call('GET', meetings + '/' + _id);
    if (output) {
      copyFileSync(path.join(env.UPLOAD_DIRECTORY, condo, minutes + '.pdf'), path.join(output, 'minutes-signed.pdf'));
    }

    // With a link
    const { _id: other } = (await call('GET', base + '/document')).find(({ category, filetype, signed }) => !signed && filetype === 'pdf' && category !== 'general_assemblies');
    const getEmail = async (text) => {
      for (const end = Date.now() + 8000; Date.now() < end; await wait(100)) {
        const found = emails.find((email) => email.includes('zoe@example.com') && email.includes(text));
        if (found) {
          return found;
        }
      }
      throw new Error('No email with ' + text);
    };
    await call('POST', base + '/signatures', { document: other, channel: 'own', signers: [{ firstname: 'Zoé', lastname: 'Test', email: 'zoe@example.com', role: 'Témoin' }] });
    const [, token] = (await getEmail('/sign/')).match(/\/sign\/([0-9a-f-]+)/);
    const guest = await openPage();
    await guest.go('/sign/' + token);
    await guest.expect('Bonjour Zoé Test');
    await draw(guest);
    await agree(guest);
    await guest.press('Recevoir un code par e-mail');
    await guest.fill('Code', (await getEmail('letter-spacing: 6px')).match(/letter-spacing: 6px[^>]*>(\d{6})/)[1]);
    if (/Invalid Date/.test(await guest.text() + await user.text())) {
      throw new Error('A date is not valid');
    }
    await guest.shot('sign-link');
    await guest.press('Signer');
    await guest.expect('Tout le monde a signé ce document');
    await guest.shot('sign-link-done');
    for (const { page: opened } of [user, bob, guest]) {
      await opened.browserContext().close();
    }
  });

  await step('example: annual assembly of the SCI', async () => {
    const company = await find('SCI du Rhin');
    const sci = '/condominium/' + company;
    const { user, call } = await open('admin', 'admin');
    const year = (await call('GET', sci + '/accounting/exercises')).find(({ state }) => state === 'opened');
    await user.go(sci + '/result');
    await user.expect('Entretien et réparations');
    await user.shot('example-sci-accounts');
    for (const month of ['01', '04', '07', '10']) {
      await call('POST', sci + '/sci/vat/' + (YEAR - 1) + '-' + month);
    }
    await call('PUT', sci + '/sci/statements/' + year._id + '/close', {});
    const assembly = sci + '/meeting/assembly';
    const { _id } = await call('POST', assembly, { label: 'Assemblée annuelle', type: 'ordinary', date: day(40) + 'T18:00:00Z', place: 'Au siège' });
    await call('POST', assembly + '/' + _id + '/agenda/create', { level: 0, label: 'Approbation des comptes', description: 'Comptes', majority: 'simple', state: 'opened' });
    await call('PUT', assembly + '/' + _id + '/state', { state: 'published' });
    await user.go(sci + '/meeting/' + _id);
    await user.press('Générer les convocations');
    await keepDocument(company, 'convocation-sci', () => user.press('Générer les convocations'));
    await user.page.browserContext().close();
  });
}

async function useOffice(user, call, hoa) {
  let building;
  await step('professional portfolio, mandate and inspections', async () => {
    const base = '/hoa/' + hoa._id;
    await call('POST', base + '/properties', { name: 'Syndicat des Lilas', address, profile: 'professional', siren: '732829320' });
    const condo = await call('POST', base + '/condominium', { condo: { name: 'Parc Monceau', region: 'fr', unit_surface: 'meter', unit_money: 'euro' }, estatesets: [{ type: 'building', address }], nbestates: 0, exercise: { fromdate: new Date(YEAR, 0, 1).toISOString() } });
    building = '/condominium/' + condo._id;
    await call('POST', base + '/office/record', { kind: 'mandate', condo: condo._id, title: 'Forfait annuel', date: YEAR + '-01-01', end: YEAR + '-12-31', annual: 2400, rate: 20, visits: 4, interval: 3 });
    await user.go(base + '/dashboard');
    await user.press('Mandats');
    await user.expect('Forfait annuel');
    await user.shot('office');
    await user.press('Suivi du cabinet');
    await user.press('Indicateurs');
    await user.expect('Budget consommé');
    await user.shot('office-indicators');
    await user.press('Indicateurs');
    await user.press('Honoraires');
    await user.expect('Décision à justifier');
    await user.press('Visites');
    await user.press('Ajouter');
    await user.fill('Intitulé', 'Visite de printemps');
    await user.press('Enregistrer');
    await user.expect('Visite de printemps');
    await user.page.keyboard.down('Control');
    await user.page.keyboard.press('k');
    await user.page.keyboard.up('Control');
    await user.page.waitForSelector('.v-dialog input');
    await user.page.type('.v-dialog input', 'Monceau');
    await user.page.waitForSelector('.v-dialog .v-list-item');
    await user.page.keyboard.press('Escape');
  });
  await step('visits from the condominium sidebar', async () => {
    await user.go(building + '/dashboard');
    await user.expect('Budget consommé');
    await user.page.waitForSelector('main .card-grid .link-card-icon[href$="/late"]');
    const showCards = () => user.page.evaluate(() => {
      const grid = document.querySelector('main .card-grid');
      window.scrollBy(0, grid.getBoundingClientRect().top - 160);
    });
    await showCards();
    await user.shot('condo-indicators');
    try {
      await user.page.setViewport({ width: 390, height: 844 });
      await wait(500);
      await showCards();
      await user.shot('condo-indicators-mobile');
    } finally { await user.page.setViewport({ width: 1400, height: 1000 }); }
    const link = 'a[href="' + building + '/visits"]';
    await user.page.waitForSelector(link);
    await user.page.evaluate(selector => document.querySelector(selector).click(), link);
    await user.expect('Visite de printemps');
    await user.press('Ajouter');
    await user.fill('Intitulé', 'Visite automnale');
    await user.press('Enregistrer');
    await user.expect('Visite automnale');
    await user.go('/hoa/' + hoa._id + '/dashboard');
    await user.press('Mandats');
    await user.expect('Forfait annuel');
    await user.press('Visites');
    await user.expect('Visite automnale');
  });
  await step('consolidate building indicators', async () => {
    const base = '/hoa/' + hoa._id;
    await call('POST', base + '/condominium', { condo: { name: 'Parc Nord', region: 'fr', unit_surface: 'meter', unit_money: 'euro' }, estatesets: [{ type: 'building', address }], nbestates: 0, exercise: { fromdate: new Date(YEAR, 0, 1).toISOString() } });
    await user.go(building + '/dashboard');
    await user.go(base + '/dashboard');
    await user.press('Suivi du cabinet');
    await user.press('Indicateurs');
    await user.expect('Total · EUR');
    await user.expect('Parc Nord');
    await user.press('Exporter en CSV');
    await user.pick('Copropriété', 'Parc Nord');
    await user.expect('Budget consommé');
    if ((await user.text()).includes('Total · EUR')) throw new Error('Unfiltered totals');
  });
  await step('filter linked calls in rental operations', async () => {
    const created = await call('POST', '/hoa/' + hoa._id + '/sci', { name: 'SCI du Parc', company: { regime: 'is', siren: '732829320', capital: 1000, manager: 'Camille Test', address }, exercise: { fromdate: YEAR + '-01-01', todate: YEAR + '-12-31' }, associates: [{ firstname: 'Camille', lastname: 'Test', email: 'manager@example.com', shares: 100 }] });
    const condo = new ObjectId(created._id);
    const draft = { condo, date: new Date(YEAR + '-01-01'), category: 'condo_provisions', amount: 116, state: 'draft' };
    await db.collection('scioperations').insertMany([{ ...draft, label: 'Appel lié', source: 'call:' + condo + ':' + condo }, { ...draft, label: 'Saisie libre' }]);
    await user.go('/condominium/' + condo + '/operations');
    await user.expect('Saisie libre');
    await user.press('Appels de fonds à confirmer (1)');
    await user.expect('Appel lié');
    if ((await user.text()).includes('Saisie libre')) throw new Error('Unlinked operation in calls filter');
    await user.press('Appels de fonds à confirmer (1)');
    await user.expect('Saisie libre');
  });
  await step('co-owner invites a relative without an account', async () => {
    const { terms } = await db.collection('users').findOne({ username: 'manager' });
    const email = 'familyowner@example.com';
    await api()('POST', '/auth/register', { username: 'familyowner', password: PASSWORD, contact: { firstname: 'Jean', lastname: 'Test', email }, language: 'fr', terms: terms.version });
    await db.collection('users').updateOne({ username: 'familyowner' }, { $set: { state: 'active' } });
    const [set] = await call('GET', building + '/estatesets');
    const lot = await call('POST', building + '/estate', { type: 'appartment', num: 1, area: 50, fraction: 1000, resident: 1, owners: [], estateset: set._id });
    await call('POST', building + '/estate/' + lot._id + '/owner', { type: 'user', user: { email } });
    const session = await api()('POST', '/auth/login', { username: 'familyowner', password: PASSWORD });
    const owner = await openPage(JSON.stringify(session));
    await owner.go(building + '/dashboard');
    await owner.press('Proches en copie');
    await owner.page.type('main input[type=email]', 'relative@example.com');
    await owner.press('Inviter');
    await owner.expect('En attente');
    const invite = emails.find(text => text.includes('relative@example.com') && text.includes('/copies#accept/'));
    if (!invite) throw new Error('No invitation delivered');
    const guest = await openPage();
    await guest.go(invite.match(new RegExp('/copies#accept/[0-9a-f]{64}'))[0]);
    await guest.press('Accepter les notifications');
    await guest.expect('Adresse confirmée');
    await owner.page.reload({ waitUntil: 'networkidle0' });
    await owner.press('Proches en copie');
    await owner.expect('Confirmée');
    await guest.page.browserContext().close();
    await owner.page.browserContext().close();
  });
  await step('recent two-factor sign-in opens read-only support', async () => {
    const owner = await db.collection('users').findOne({ username: 'modern' });
    await db.collection('hoas').insertOne({ name: 'Cabinet distant', owner: owner._id, users: [], address });
    await user.go('/admin/organisations');
    await user.press('Cabinet distant');
    await user.page.waitForSelector('.v-dialog input');
    await user.page.type('.v-dialog input', 'Ticket 12345');
    await user.press('Ouvrir un accès support');
    await user.page.waitForSelector('.v-system-bar .v-btn');
    await user.expect('Cabinet distant');
    await user.press('Terminer l’accès');
  });
}

/** Import, bank, direct debits, calls for funds and every page of a condominium. */
async function useCondominium(user, call, hoa) {
  // Include the outstanding debt and bank statement even in the first weeks of the year.
  const debtDate = day(-40);
  const exerciseStart = [YEAR + '-01-01', debtDate].sort()[0];
  let condo;
  let base;
  await step('real estate sets in an existing organisation', async () => {
    await user.go('/hoa/' + hoa._id + '/create');
    await user.fill('Nom de la copropriété', 'Résidence du Parc');
    await user.fill('Nombre de lots', '5');
    await user.press('Continuer');
    await user.expect('Ensemble immobilier 1');
    const checkWidth = async () => {
      const fits = await user.page.$eval('#set-0', title => {
        const section = title.closest('section');
        return section.querySelector('.v-input').clientWidth >= section.clientWidth - 2;
      });
      if (!fits) throw new Error('The estate set fields do not fill the form');
    };
    await checkWidth();
    await user.shot('real-estate-set');
    try {
      await user.page.setViewport({ width: 390, height: 844 });
      await wait(500);
      await checkWidth();
      await user.shot('real-estate-set-mobile');
    } finally {
      await user.page.setViewport({ width: 1400, height: 1000 });
    }
    await user.fill('Rue', '10 rue du Parc');
    await user.fill('Code Postal', '75001');
    await user.fill('Ville', 'Paris');
    await user.press('Ajouter un ensemble immobilier');
    await user.expect('Ensemble immobilier 2');
    await user.press('Continuer');
    await user.expect('Ensemble immobilier 2');
    await user.press('Supprimer');
    await user.press('Continuer');
    await user.expect("Début de l'exercice");
  });

  await step('import of a condominium', async () => {
    condo = await call('POST', '/hoa/' + hoa._id + '/condominium', { condo: { name: 'Résidence des Lilas', region: 'fr', unit_surface: 'meter', unit_money: 'euro' }, estatesets: [{ type: 'building', address }], nbestates: 0, exercise: { fromdate: exerciseStart, todate: YEAR + '-12-31' } });
    base = '/condominium/' + condo._id;
    const file = path.join(data, 'lots.csv');
    writeFileSync(file, '\ufeffLot;Type;Surface;Tantièmes;Nom;Prénom;E-mail;Solde dû\r\n1;Appartement;65,5;600;Dupont;Claude;claude@example.com;300\r\n2;Commerce;40;400;Martin;Alex;;0\r\n');
    await user.go(base + '/details');
    await user.press('Importer depuis un tableur');
    if (only === 'review') writeFileSync(file, 'Référence;Parts A;Nom;Solde dû\r\n1;600;Dupont;300\r\n2;400;Martin;0\r\n');
    await user.upload('Tableur', file);
    if (only === 'review') {
      await user.pick('1 · Référence', 'Numéro de lot');
      await user.pick('2 · Parts A', 'Tantièmes');
      await user.press('Vérifier l’aperçu');
    }
    await user.expect('2 lot(s)');
    await user.fill('512 - Banque', 700);
    await user.fill('105 - Fonds de travaux', 1000);
    await user.shot('import');
    await user.press('Importer');
    await user.expect('Dupont');
  });

  if (only === 'review') {
    await step('add a council member without invoice reviews', async () => {
      await user.press('Gouvernance');
      await user.press('Ajouter un membre');
      await user.pick('Copropriétaire (facultatif)', 'Dupont');
      await user.pick('Fonction', 'Présidence du conseil syndical');
      await user.pick('Fonction', 'Membre du conseil syndical');
      await user.page.evaluate(end => {
        const dates = [...document.querySelectorAll('main input[type=date]')].filter(el => el.offsetParent);
        const field = dates.at(-1);
        field.value = end;
        field.dispatchEvent(new Event('input', { bubbles: true }));
      }, (YEAR + 1) + '-12-31');
      await user.press('Enregistrer');
      await user.expect('Membre du conseil syndical');
      const { current } = await call('GET', base + '/meeting/governance');
      if (!current.some(m => m.type === 'member' && m.guest && m.name.includes('Dupont'))) throw new Error('Missing council mandate');
      await user.shot('council');
    });
    await step('record governance decisions outside the council', async () => {
      for (const [type, label] of [['manager', 'Syndic'], ['consultation', 'Seuil de consultation'], ['competition', 'Seuil de mise en concurrence'], ['video', 'Participation en visioconférence']]) {
        await user.press('Enregistrer une décision');
        if (type !== 'manager') await user.pick('Type de décision', label);
        if (type === 'consultation') {
          await user.press('Enregistrer');
          await user.expect('Le champ Prise d’effet est obligatoire');
          await user.expect('Le champ Montant TTC en euros est obligatoire');
        }
        await user.page.evaluate(year => {
          const inputs = [...document.querySelectorAll('main form input')].filter(el => el.offsetParent);
          const set = (input, value) => {
            input.value = value;
            input.dispatchEvent(new Event('input', { bubbles: true }));
          };
          inputs.filter(el => el.type === 'date').forEach((el, i) => set(el, (year + i) + '-01-01'));
          const name = inputs.find(el => el.type === 'text' && !el.closest('.v-select'));
          if (name) set(name, 'Cabinet Test');
        }, YEAR);
        if (type !== 'video') await user.fill('Montant TTC en euros', type === 'competition' ? '1 234,56' : '1234.56');
        const result = user.page.waitForResponse(response => response.url().endsWith('/meeting/governance') && response.request().method() === 'POST');
        await user.press('Enregistrer');
        const response = await result;
        if (!response.ok()) throw new Error('Rejected decision ' + response.request().postData());
        const row = await response.json();
        if (row.type !== type || (type === 'video' ? row.enabled !== false : row.amount !== 1234.56)) throw new Error('Wrong decision ' + JSON.stringify(row));
      }
    });
    await step('submit an invoice and record it once', async () => {
      const { terms } = await db.collection('users').findOne({ username: 'manager' });
      const email = 'reviewer@example.com';
      await api()('POST', '/auth/register', { username: 'reviewer', password: PASSWORD, contact: { firstname: 'Aya', lastname: 'Test', email }, language: 'fr', terms: terms.version });
      await db.collection('users').updateOne({ username: 'reviewer' }, { $set: { state: 'active' } });
      await call('POST', '/hoa/' + hoa._id + '/manager', { email });
      await call('POST', base + '/properties', { name: condo.name, invoiceReviews: true });
      await user.go('/hoa/' + hoa._id + '/dashboard');
      await user.go(base + '/expense/create');
      await user.upload('Fichier de la facture (PDF ou photo)', path.join(data, 'invoice.pdf'));
      await user.press('Lire la facture');
      await user.expect('Vérifiez');
      await user.pick('Catégorie de dépense', 'Eau');
      await user.pick('Valideur (facultatif)', 'Aya Test');
      await user.press('Soumettre pour validation');
      await user.expect('Retirer la demande');
      const session = await api()('POST', '/auth/login', { username: 'reviewer', password: PASSWORD });
      const reviewer = await openPage(JSON.stringify(session));
      await reviewer.go(base + '/expenses?tab=reviews');
      await reviewer.expect('Valider et comptabiliser');
      if ((await call('GET', base + '/expenses')).length) throw new Error('Already posted');
      await reviewer.press('Valider et comptabiliser');
      await reviewer.expect('Décisions précédentes');
      if ((await call('GET', base + '/expenses')).length !== 1) throw new Error('Not posted once');
    });
    return;
  }
  await step('bank statement', async () => {
    const file = path.join(data, 'bank.csv');
    const date = (offset) => day(offset).split('-').reverse().join('/');
    writeFileSync(file, 'Date;Libellé;Montant\r\n' + date(-3) + ';VIR CLAUDE DUPONT CHARGES;300,00\r\n' + date(-2) + ';PRLV COMPAGNIE DES EAUX;-85,40\r\n');
    await user.go(base + '/bank');
    await user.press('Lire le compte avec une clé de votre banque');
    await user.expect('aucun paiement n\'est jamais effectué');
    await user.press('Connecter');
    await user.expect('La même clé peut servir aux factures électroniques');
    await user.shot('bankkey');
    await user.press('Annuler');
    await user.press('Importer un relevé');
    await user.upload('Relevé', file);
    await user.press('Enregistrer');
    await user.expect('2 nouveau(x) mouvement(s)');
    await user.press('Enregistrer');
    await user.press('Confirmer les 1 suggestion(s) évidente(s)');
    await user.shot('bank');
    await user.press("Choisir de quoi il s'agit");
    await user.pick('Ce mouvement est', 'Une dépense');
    await user.pick('Catégorie', 'Eau');
    await user.shot('bank-choice');
    await user.press('Enregistrer');
    await user.expect('Tous les mouvements sont rapprochés');
    await user.press('Rapprochement');
    await user.shot('reconciliation');
  });

  await step('direct debits', async () => {
    const iban = 'FR1420041010050500013M02606';
    await user.go(base + '/debits');
    await user.press('Modifier');
    for (const [label, value] of [['Identifiant créancier SEPA', 'FR72ZZZ123456'], ['IBAN', iban], ['Ville', 'Strasbourg']]) {
      await user.fill(label, value);
    }
    await user.press('Enregistrer');
    await user.press('Ajouter un mandat');
    await user.pick('Lot ou bail', 'Dupont');
    for (const [label, value] of [['Nom du titulaire du compte', 'Claude Dupont'], ['IBAN', iban], ['Ville', 'Strasbourg']]) {
      await user.fill(label, value);
    }
    await user.press('Enregistrer');
    await user.press('Préparer un fichier');
    await user.fill('1 - Claude Dupont - ' + (await call('GET', base + '/debits/mandates'))[0].reference, 50);
    await user.press('Enregistrer');
    await user.expect('Résidence des Lilas (1)');
    await user.shot('debits');
  });

  // Only in the database, so that the accounts of the next steps do not change
  await step('game behind the wall', async () => {
    const guest = await openPage();
    // Without waiting for the fifteen seconds
    await guest.page.evaluateOnNewDocument(() => {
      const { setTimeout: start } = window;
      window.setTimeout = (action, delay, ...values) => start(action, delay === 15000 ? 300 : delay, ...values);
    });
    await guest.page.reload({ waitUntil: 'load' });
    await guest.page.waitForSelector('.blinking', { timeout: 8000 });
    const breakBricks = (from, to) => guest.page.$$eval('.hero-wall .brick', (bricks, from, to) => bricks.slice(from, to).forEach((brick) => brick.click()), from, to);
    await breakBricks(0, 4);
    if (await guest.page.$('.blinking.broken')) {
      throw new Error('A broken brick blinks');
    }
    await wait(250);
    await guest.shot('game-bricks');
    await wait(1000);
    if (await guest.page.$('.wall-game')) {
      throw new Error('The game starts too early');
    }
    await breakBricks(4, 5);
    await guest.expect('Vous avez cassé le mur');
    await guest.shot('game-start');
    // The game changes locally. Network activity on the home page does not tell us when it is playable.
    const playing = () => guest.page.waitForSelector('.wall-game:not(:has(.panel)) canvas', { visible: true });
    await guest.press('Défendre la maison', playing);
    await guest.page.keyboard.down('Space');
    for (let move = 0; move < 6; move++) {
      const key = move % 2 ? 'ArrowLeft' : 'ArrowRight';
      await guest.page.keyboard.down(key);
      await wait(1500);
      await guest.page.keyboard.up(key);
    }
    await guest.shot('game-playing');
    await guest.page.keyboard.up('Space');
    await guest.page.keyboard.press('KeyP');
    await guest.expect('Séance suspendue');
    await guest.press('Reprendre', playing);
    await guest.press('Fermer', () => guest.page.waitForFunction(() =>
      document.querySelector('.hero-wall .brick') && !document.querySelector('.wall-game, .hero-wall .broken')
    ));
    await guest.page.close();
  });

  await step('long lists', async () => {
    const { _id: category } = await db.collection('expensecategories').findOne({ code: { $exists: true } });
    const known = { condo: new ObjectId(condo._id), long: true };
    const getDate = (index) => new Date(Date.now() - index * 5 * DAY);
    await db.collection('expenses').insertMany(Array.from({ length: 400 }, (_, index) => ({ ...known, label: 'Dépense ' + index, category, fromdate: getDate(index), frequency: { type: 'once' }, amount: 10.5 + index, division: { type: 'fraction' }, lastupdate: new Date() })));
    await db.collection('documents').insertMany(Array.from({ length: 3000 }, (_, index) => ({ ...known, name: 'Pièce ' + index, category: 'misc', filetype: 'pdf', created: getDate(index / 5) })));
    const measure = async (page, limit) => {
      const time = Date.now();
      await user.go(base + page);
      if (Date.now() - time > limit) {
        throw new Error(page + ' took ' + (Date.now() - time) + ' ms');
      }
    };
    await measure('/expenses', 5000);
    await user.fill('Rechercher', 'depense 309,50');
    await user.expect('1 sur ');
    await user.expect('Dépense 299');
    await user.shot('expenses-filter');
    // The search is still there when the user comes back
    await user.go(base + '/dashboard');
    await user.go(base + '/expenses');
    await user.expect('1 sur ');
    await user.fill('Rechercher', 'depense');
    await user.pick('Année', String(new Date().getFullYear() - 2));
    await user.expect(' sur 4');
    await measure('/document', 5000);
    await user.fill('Rechercher', 'PIECE 2999');
    await user.expect('1 sur 3');
    await user.shot('documents-filter');
    for (const name of ['expenses', 'documents']) {
      await db.collection(name).deleteMany({ long: true });
    }
    // Forget the search
    await user.page.reload({ waitUntil: 'networkidle0' });
  });

  await step('works fund, call for funds and approval', async () => {
    const works = await call('POST', base + '/budget', { label: 'Toiture', type: 'exceptional', amount: 2000, division: { type: 'fraction' } });
    await user.go(base + '/expenses');
    await user.press('Emprunts et subventions');
    await user.expect('Utiliser le fonds de travaux');
    await user.press((await user.page.$$eval('button', (list) => list.map((item) => item.innerText.trim()).find((text) => /^utiliser le fonds/i.test(text)))));
    await user.fill('Libellé', 'Fonds pour la toiture');
    await user.fill('Montant', 400);
    await user.press('Enregistrer');
    await user.expect('Fonds pour la toiture');
    await user.go(base + '/worksfund');
    await user.expect('Solde du compte 105');
    await user.expect('Fonds pour la toiture');
    await user.press('Quotes-parts');
    await user.expect('Quote-part nette');
    await user.press('Banque et intérêts');
    await user.expect('Compte bancaire dédié');
    await user.press('Suspensions');
    await user.expect('Les nouveaux appels');
    await user.shot('worksfund-pauses');
    const fundraising = await call('POST', base + '/fundraising', { label: 'Appel', budgets: [works._id], splits: 1 });
    const url = base + '/fundraising/' + fundraising._id;
    const draft = await call('GET', url);
    draft.splits[0].amounts = [1000];
    draft.splits.push({ ...draft.splits[0], requestdate: new Date(Date.now() + 86400000) });
    await call('PUT', url, draft);
    await keepDocument(condo._id, 'call', async () => {
      const result = await call('PUT', url + '/state', { state: 'published' });
      if (!result.delivery.created || result.delivery.failures) throw new Error('Publication failed to issue the call');
    });
    await user.go(url);
    await user.expect('Documents mis à disposition');
    user.page.once('dialog', dialog => dialog.accept());
    await keepDocument(condo._id, 'call-early', () => user.press('Envoyer aux copropriétaires'));
    await user.page.waitForFunction(() => document.querySelectorAll('main .mdi-check').length >= 2);
    if (await ended(start(server, 'jobs/fundraisings.js')) !== 0) {
      throw new Error('The task of the calls failed');
    }
    await user.go(base + '/accounting');
    await user.press('Exercice comptable');
    await user.shot('exercises');
  });

  await step('letters', async () => {
    const waitEmail = async (to, pattern) => {
      for (const end = Date.now() + 30000; Date.now() < end; await wait(200)) {
        const found = emails.filter((email) => email.includes(to)).map((email) => email.match(pattern)?.[1]).filter(Boolean).at(-1);
        if (found) {
          return found;
        }
      }
      throw new Error('No email to ' + to + ' with ' + pattern);
    };
    const keep = async (name, url, headers) => {
      const response = await fetch(API + url, { headers });
      const content = Buffer.from(await response.arrayBuffer());
      if (!response.ok || !content.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
        throw new Error(name + ' is not a PDF document');
      }
      if (output) {
        writeFileSync(path.join(output, name + '.pdf'), content);
      }
    };
    await user.go(base + '/meeting/create/extraordinary');
    await user.pick('Créer à partir de', 'Rénovation énergétique');
    await user.expect('emprunt collectif et aides. Complétez ce qui est entre crochets');
    await user.shot('assembly-template');
    await user.press('Créer');
    await user.expect("Travaux d'économies d'énergie");
    await user.expect('Emprunt collectif');
    await user.shot('assembly-template-agenda');
    const assembly = base + '/meeting/assembly';
    const { _id } = await call('POST', assembly, { label: 'Assemblée annuelle', type: 'ordinary', date: day(40) + 'T18:00:00Z', place: 'Salle des fêtes', consultation: 'Sur rendez-vous' });
    await call('POST', assembly + '/' + _id + '/agenda/create', { level: 0, label: 'Approbation des comptes', description: 'Comptes de l\'exercice', majority: 'simple', state: 'opened' });
    await call('PUT', assembly + '/' + _id + '/state', { state: 'published' });
    const { convocation } = await call('POST', assembly + '/' + _id + '/convocation');
    await user.go(base + '/document/' + convocation);
    await user.press('Envoyer');
    await user.expect('au moins 21 jours');
    await user.pick("Mode d'envoi", 'Remise numérique avec preuve');
    await user.expect("Pas d'adresse e-mail");
    await user.expect("n'est pas un prestataire qualifié");
    await user.page.$$eval('.v-dialog .v-checkbox', (list) => list.find((item) => item.innerText.includes("J'ai compris")).querySelector('input').click());
    await user.shot('mail-dialog');
    await user.press('Envoyer (1)');
    const token = await waitEmail('claude@example.com', /\/delivery\/([0-9a-f]{24}-[0-9a-f]{64})/);
    const recipient = await openPage();
    await recipient.go('/delivery/' + token);
    await recipient.expect('un document vous attend');
    if (/Lilas|Assemblée/.test(await recipient.text())) {
      throw new Error('The sender is shown before the answer');
    }
    await recipient.press('Recevoir un code par e-mail');
    await recipient.shot('delivery-code');
    await recipient.fill('Code', await waitEmail('claude@example.com', />\s*(\d{6})\s*</));
    await recipient.press('Accepter et lire');
    await recipient.expect('Vous avez accepté ce document');
    await recipient.shot('delivery-accepted');
    await keep('delivery-letter', '/delivery/letter', { 'Delivery-Token': token });
    await keep('delivery-proof', '/delivery/proof', { 'Delivery-Token': token });
    await recipient.page.browserContext().close();
    await user.go(base + '/document');
    await user.go(base + '/mail');
    await user.expect('Reçu');
    await user.shot('mail');
    await user.press('Afficher');
    await user.expect('Preuve de dépôt');
    await user.shot('mail-letter');
    await user.press('Fermer');
    await user.press('Choix des personnes');
    await user.press('Modifier');
    await user.pick('Choix', 'Demande le papier');
    await user.press('Enregistrer');
    await user.expect('Demande le papier');
    await user.shot('mail-people');
    await user.go('/hoa/' + hoa._id + '/settings');
    await user.press('Courriers');
    await user.expect('Maileva');
    await user.shot('mail-providers');
    await user.press('Connecter');
    await user.shot('mail-provider');
    await user.press('Annuler');
    await user.expect('Copies sur un drive');
    await user.expect('Nextcloud, kDrive (WebDAV)');
  });

  await step('payments, invoices and register', async () => {
    await user.go(base + '/payments');
    await user.press('Liens des payeurs');
    await user.shot('payment-links');
    await user.press('Prestataires');
    for (const name of ['Stripe', 'Mollie', 'PayPal']) {
      await user.expect(name);
    }
    await user.press('Connecter');
    await user.press('Annuler');
    await user.shot('payment-providers');
    const [link] = await call('GET', base + '/payments/links');
    const payer = await openPage();
    await payer.go('/pay/' + link.token);
    await payer.expect('À payer');
    await payer.expect('IBAN');
    await payer.shot('pay');
    await payer.page.browserContext().close();
    const now = new Date();
    await db.collection('einvoices').insertOne({ condo: new ObjectId(condo._id), direction: 'in', provider: 'superpdp', test: false, state: 'received', events: [], reference: '1', number: 'F-1', date: now, partner: { name: 'Plombier du Test', siren: '552100554' }, total: 120, vat: 20, created: now });
    await user.go(base + '/einvoices');
    await user.expect('Plombier du Test');
    await user.press('Enregistrer');
    await user.expect('Garder seulement le document');
    await user.shot('einvoice-record');
    await user.press('Annuler');
    await user.press('Refuser');
    await user.press('Annuler');
    await user.press('Prestataires');
    await user.expect('SUPER PDP');
    await user.shot('einvoice-providers');
    await user.go(base + '/details');
    await user.press('Propriétés');
    await user.expect('Registre national');
    await user.press('Modifier');
    await user.fill("Numéro d'immatriculation", 'AA1234567');
    await user.press('Enregistrer');
    await user.expect('AA1234567');
    await user.press('Mise à jour annuelle');
    await user.press('Enregistrer');
    await user.expect('Fonds de travaux');
    await user.shot('register');
    await user.page.evaluate(() => [...document.querySelectorAll('.v-switch')].find((item) => item.innerText.includes('ne voit que son propre solde')).querySelector('input').click());
    await wait(500);
    await user.expect('Soldes des copropriétaires');
    await user.shot('private-balances');
    await user.page.$$eval('details', (list) => list.forEach((item) => { item.open = true; }));
    await user.press('Connecter');
    await user.expect('Certificat et clé privée');
    await user.shot('register-certificate');
    await user.press('Annuler');
    await user.page.$$eval('details', (list) => list.at(-1)?.scrollIntoView());
    await user.shot('register-declaration');
  });

  await step('plan of the service', async () => {
    await user.go(base + '/plan');
    await user.expect('lettres recommandées papier');
    await user.press('Commander');
    await user.fill('Lettres en plus (10,00 € HT chacune)', '5');
    await user.page.$$eval('.v-dialog input[type=checkbox]', ([box]) => box.click());
    await user.shot('plan-order');
    await user.press('Enregistrer');
    await user.expect('Annuler la commande');
    await user.shot('plan-pay');
    await user.go('/admin/plan');
    await user.expect('Résidence des Lilas');
    await user.press('Virement reçu');
    await keepDocument(condo._id, 'plan-invoice', () => user.press('Enregistrer'));
    await user.expect('Payée');
    await user.shot('plan-admin');
    // A legal rate which was found for the next half-year
    const period = getHalfYear(getNextHalfYear(new Date()));
    await db.collection('legalrates').insertOne({ period, state: 'proposed', rate: 2.6, found: new Date() });
    await user.go('/admin/legalrates');
    await user.expect('À confirmer');
    await user.shot('legal-rates');
    await user.press('Confirmer');
    await user.expect('Les intérêts déjà ajoutés ne changent pas');
    await user.press('Enregistrer');
    await user.page.waitForFunction(() => !document.body.innerText.includes('À confirmer'));
    await user.go(base + '/plan');
    await user.expect('Prolonger');
    await user.expect('Lettres restantes');
    await user.expect('Signatures restantes : 5 sur 5');
    await user.shot('plan');
    await user.press('Acheter des lettres');
    await user.expect('Total : 120,00 € TTC');
    await user.shot('plan-letters');
    await user.press('Annuler');
    await user.go('/hoa/' + hoa._id + '/plan');
    await user.expect('copropriétés et SCI');
    await user.press('Commander');
    await user.fill("SIREN de l'organisation", '552100554');
    await user.page.$$eval('.v-dialog input[type=checkbox]', ([box]) => box.click());
    await user.shot('plan-pro-order');
    await user.press('Enregistrer');
    await user.expect('Annuler la commande');
    await user.shot('plan-pro');
  });

  await step('expense of an invoice', async () => {
    const [pdf, photo] = ['invoice.pdf', 'invoice.jpg'].map((name) => path.join(data, name));
    const read = async (file) => {
      await user.go(base + '/expenses');
      await user.go(base + '/expense/create');
      await user.upload('Fichier de la facture (PDF ou photo)', file);
      await user.press('Lire la facture');
      await user.expect('Vérifiez');
    };
    await read(photo);
    await user.expect("Lu sur l'image du document");
    await user.pick('Catégorie de dépense', 'Eau');
    await user.shot('invoice-expense');
    await keepDocument(condo._id, 'invoice-photo', () => user.press('Créer'));
    await user.expect('SARL Plomberie Martin - F-2026-0142');
    const [expense] = (await call('GET', base + '/expenses')).filter(({ invoice }) => invoice?.number === 'F-2026-0142');
    if (expense?.amount !== 1100 || expense.fromdate.slice(0, 10) !== YEAR + '-01-12') {
      throw new Error('The invoice is not read: ' + JSON.stringify(expense));
    }
    await read(pdf);
    await user.expect('peut-être déjà enregistrée');
    await user.shot('invoice-duplicate');
    await user.go(base + '/expense/' + expense._id);
    await user.shot('invoice-attached');
    await user.press('Ouvrir la facture');
    await user.expect('SARL Plomberie Martin - F-2026-0142');
  });

  const { _id: estate } = (await call('GET', base + '/places'))[0];
  // An old debt of the first owner
  const numbers = await call('GET', base + '/accounting/numbers');
  const { _id: year } = await call('GET', base + '/accounting/exercise/current');
  const getNumber = (code) => numbers.find((number) => number.code === code)._id;
  await call('POST', base + '/accounting/exercise/' + year + '/entry', { label: 'Solde ancien', date: debtDate, splits: [{ accountnumber: getNumber('450-1'), debit: 210 }, { accountnumber: getNumber('512-01'), credit: 210 }] });
  await useManagement(user, call, base, condo._id, { prefix: 'condominium', place: { label: 'Lot', name: 'Lot #1', reading: 'Lot #1', person: 'Dupont', late: estate } });

  await step('documents and steps of an assembly', async () => {
    await user.go(base + '/document');
    // The button of each document has the same name
    await (await user.page.$$('main .v-tab'))[1].click();
    await wait(500);
    await user.upload('Fichier', path.join(data, 'invoice.jpg'));
    await user.pick('Catégorie', 'Divers');
    await user.press('Envoyer');
    await user.expect('invoice.jpg');
    await user.shot('document-upload');
    const assembly = await call('POST', base + '/meeting/assembly', { label: 'Assemblée du Test', type: 'ordinary', date: new Date(Date.now() + 40 * DAY).toISOString(), place: 'Salle des fêtes' });
    await user.go(base + '/meeting/' + assembly._id);
    await user.press('Étapes');
    await user.expect("Joindre les comptes de l'exercice");
    await user.shot('assembly-steps');
  });

  await step('co-owner: problem, chosen document and departure', async () => {
    const { terms } = await db.collection('users').findOne({ username: 'manager' });
    await api()('POST', '/auth/register', { username: 'coowner', password: PASSWORD, contact: { firstname: 'Alex', lastname: 'Martin', email: 'coowner@example.com' }, language: 'fr', terms: terms.version });
    await db.collection('users').updateOne({ username: 'coowner' }, { $set: { state: 'active' } });
    const { _id: second } = (await call('GET', base + '/estates'))[1];
    await call('POST', base + '/estate/' + second + '/owner', { type: 'user', user: { email: 'coowner@example.com' } });
    await user.go(base + '/task');
    await user.go(base + '/document');
    await (await user.page.$$('main .v-tab'))[1].click();
    await wait(500);
    await user.upload('Fichier', path.join(data, 'invoice.pdf'));
    await user.pick('Catégorie', 'Divers');
    await user.page.evaluate(() => [...document.querySelectorAll('.v-checkbox input')].filter((item) => item.offsetParent).pop().click());
    await user.pick('Qui peut le voir', 'Alex Martin');
    await user.page.keyboard.press('Escape');
    await user.shot('document-readers');
    await user.press('Envoyer');
    await user.expect('invoice.pdf');

    const signed = await api()('POST', '/auth/login', { username: 'coowner', password: PASSWORD });
    const owner = await openPage(JSON.stringify(signed));
    await owner.go(base + '/document');
    await owner.expect('invoice.pdf');
    await owner.go(base + '/matters');
    await owner.press('Signaler un problème');
    await owner.fill("De quoi s'agit-il ?", 'Ampoule grillée');
    await owner.upload('Photos ou fichiers PDF', path.join(data, 'invoice.jpg'));
    await owner.press('Enregistrer');
    await owner.expect('Ampoule grillée');
    await owner.shot('coowner-matter');
    await owner.go(base + '/dashboard');
    if (await owner.page.$('.v-navigation-drawer a[href^="/hoa/"], .v-app-bar a[href^="/hoa/"]')) {
      throw new Error('The co-owner has a link to the private organisation');
    }
    await owner.shot('coowner-sharing');
    await owner.press('Les montrer aux membres');
    await owner.expect('Les membres voient vos numéros de téléphone');
    for (const page of ['dashboard', 'matters', 'calendar', 'poll', 'logbook', 'accounting', 'accounting/cashbook']) {
      await owner.go(base + '/' + page);
    }
    await owner.go(base + '/details');
    await owner.expect('Les gestionnaires ont choisi de ne vous montrer que votre propre solde.');
    await owner.shot('coowner-private-balances');
    await owner.page.close();

    const assembly = await call('POST', base + '/meeting/assembly', { label: 'Assemblée avec départ', type: 'ordinary', date: new Date(Date.now() + 40 * DAY).toISOString(), place: 'Salle des fêtes', consultation: 'Les lundis' });
    const link = base + '/meeting/assembly/' + assembly._id;
    await call('POST', link + '/agenda/create', { level: 1, label: 'Budget', description: 'Vote', majority: 'simple', state: 'opened' });
    for (const state of ['published', 'opened']) {
      await call('PUT', link + '/state', { state });
    }
    await user.go(base + '/meeting/' + assembly._id);
    await user.press('Participants');
    for (const type of ['Arrivée', 'Départ']) {
      await user.press(type);
      await user.pick('Avant le vote de', 'Budget');
      await user.press('Enregistrer');
    }
    await user.expect('Parti');
    await user.shot('assembly-departure');

    // A representative with an account, who is not a member of the condominium
    await api()('POST', '/auth/register', { username: 'proxy', password: PASSWORD, contact: { firstname: 'Sam', lastname: 'Mandataire', email: 'proxy@example.com' }, language: 'fr', terms: terms.version });
    await db.collection('users').updateOne({ username: 'proxy' }, { $set: { state: 'active' } });
    const participant = (await call('GET', link)).participants.find(({ left }) => !left);
    await call('POST', link + '/participant/' + encodeURIComponent(participant.code) + '/attendance', { type: 'user', user: { email: 'proxy@example.com' } });
    const proxy = await openPage(JSON.stringify(await api()('POST', '/auth/login', { username: 'proxy', password: PASSWORD })));
    await proxy.go('/vote/' + assembly._id);
    await proxy.expect('Bonjour Sam Mandataire');
    await proxy.shot('representative-account');
    await proxy.press('Pour');
    await proxy.press('Confirmer mes votes');
    await proxy.press('Oui');
    await proxy.expect('Les votes sont confirmés.');
    await proxy.page.close();
  });

  await step('balance sheet of a condominium', async () => {
    await user.go(base + '/accounting');
    await user.press('Bilan et compte de résultat');
    await user.expect('Prévisionnel à la clôture');
    await user.shot('statements-condominium');
    await printStatements(user, condo._id, 'statements-condominium', 'Partager avec les copropriétaires');
  });

  await step('sale of an estate', async () => {
    const [{ _id: estate }] = await call('GET', base + '/estates');
    const page = base + '/estate/' + estate;
    const now = new Date().toISOString();
    await call('POST', page + '/sale', { date: now });
    await call('POST', page + '/sale', { kind: 'opposition', received: now, claims: { recent: 850, previous: 120 }, reason: 'Appels de fonds de janvier et avril, impayés.', domicile: '1 rue du Test, 75001 Paris' });
    await user.go(page + '?tab=sale');
    await user.press('Créer un pré-état daté');
    await user.press('Enregistrer');
    await user.expect('Pré-état daté - ');
    await user.expect('Opposition au prix de vente - ');
    await user.press("S'opposer au versement du prix");
    await user.expect('Avis du notaire reçu le');
    await user.shot('sale-opposition-form');
    await user.press('Annuler');
    await wait(400);
    await user.shot('sale-tab');
    for (const { _id, kind } of await call('GET', page + '/sales')) {
      // Each document has its own tab
      await user.go(page + '?tab=sale');
      await user.go('/pdf/condominium/' + condo._id + '/sale/' + _id);
      await user.expect({ before: 'Fiche synthétique', statement: '3. Sommes', opposition: 'Élection de domicile' }[kind]);
      await user.shot('sale-' + kind);
    }
  });

  await step('notifications', async () => {
    const { owner } = await db.collection('hoas').findOne({ _id: new ObjectId(hoa._id) });
    await db.collection('notifications').insertOne({ user: owner, condo: new ObjectId(condo._id), title: 'notif.signature_ended', description: 'notif.signature_ended_descr', created: new Date(), read: false, icon: 'draw', category: 'document', label: 'Bail' });
    await user.go('/user/notifications');
    await user.expect('Document non signé');
    await user.shot('notifications');
    await user.press('Tout marquer comme lu');
    await wait(500);
    if (await db.collection('notifications').countDocuments({ user: owner, title: 'notif.signature_ended', read: false }) > 0 || await user.page.evaluate(() => document.body.innerText.includes('Tout marquer comme lu'))) {
      throw new Error('Some notifications are still unread');
    }
    const page = user.page;
    await page.setViewport({ width: 375, height: 812 });
    try {
      await user.go('/user/profile');
      const email = 'input[aria-label="Retards de loyer · E-mail"]';
      const toggleGroup = async () => {
        await page.waitForSelector(email);
        await page.$eval(email, input => input.closest('details').querySelector('summary').click());
      };
      await toggleGroup();
      const previous = await page.$eval(email, input => input.checked);
      await page.click(email);
      await user.shot('notification-preferences');
      await user.press('Mettre à jour');
      await page.reload({ waitUntil: 'networkidle0' });
      await toggleGroup();
      if (await page.$eval(email, input => input.checked) === previous) throw new Error('Rent alert preference not saved');
    } finally {
      await page.setViewport({ width: 1400, height: 1000 });
    }
  });

  await step('pages of a condominium', async () => {
    const [{ _id: estate }, { _id: second }] = await call('GET', base + '/estates');
    const { _id: exercise } = await call('GET', base + '/accounting/exercise/current');
    await user.go(base + '/estate/' + second);
    await user.press('Ajouter des indivisaires');
    await user.shot('joint-estate-form');
    const row = (await user.page.$$('.v-dialog .v-row')).at(-1);
    for (const [index, value] of ['Alix', 'Indivis'].entries()) {
      await (await row.$$('input'))[index].type(value);
    }
    await user.press('Enregistrer');
    await user.expect("Aucun mandataire commun n'a été désigné");
    await user.expect('Alix Indivis');
    await user.shot('joint-estate');
    const pages = ['dashboard', 'details', 'task', 'expenses', 'expense/create', 'budget/create', 'fundraisings', 'fundraising/create', 'accounting', 'accounting/cashbook', 'accounting/exercise/' + exercise + '/statements', 'accounting/exercise/' + exercise + '/entry/create', 'meeting', 'meeting/create/ordinary', 'document', 'message', 'notification', 'estate/' + estate, 'estate/' + estate + '/owner'];
    for (const page of pages) {
      await user.go(base + '/' + page);
    }
    for (const page of ['/user/dashboard', '/user/profile', '/user/data', '/user/notifications', '/hoa/' + hoa._id + '/dashboard', '/hoa/' + hoa._id + '/settings', '/terms', '/privacy', '/processing', '/legal', '/help', '/about']) {
      await user.go(page);
    }
  });
}

/** The pages shared by a condominium and an SCI, with the mouse and the keyboard. */
async function useManagement(user, call, base, condoid, { place, prefix }) {
  await step(prefix + ': incident, quote and supplier', async () => {
    await user.go(base + '/suppliers');
    await user.press('Ajouter un fournisseur');
    await user.fill('Nom', 'Toitures du Test');
    await user.fill('Téléphone', '0102030405');
    await user.shot(prefix + '-supplier-form');
    await user.press('Enregistrer');
    await user.press('Ajouter un contrat');
    await user.fill('Nom', 'Entretien de la chaudière');
    await user.pick('Fournisseur', 'Toitures du Test');
    await user.fill('Montant annuel', 480);
    await user.press('Enregistrer');
    await user.expect('Entretien de la chaudière');
    await user.shot(prefix + '-suppliers');
    await user.go(base + '/matters');
    await user.press('Nouvelle intervention');
    await user.fill("De quoi s'agit-il ?", 'Fuite du toit');
    await user.fill('Endroit', 'Combles');
    await user.pick(place.label, place.name);
    await user.upload('Photos ou fichiers PDF', path.join(data, 'invoice.jpg'));
    await user.shot(prefix + '-matter-form');
    await user.press('Enregistrer');
    await user.expect('n° 1 - Fuite du toit');
    await user.press('Ajouter un devis');
    await user.fill('Nom', 'Réparation');
    await user.pick('Fournisseur', 'Toitures du Test');
    await user.fill('Montant', 350);
    await user.press('Enregistrer');
    await user.press('Retenir');
    await user.expect('Commandé');
    await user.fill('Message', 'Le couvreur passe lundi.');
    await user.press('Envoyer');
    await user.expect('Le couvreur passe lundi.');
    await user.press("Changer l'état");
    await user.pick("Changer l'état", 'Terminé');
    await user.press('Enregistrer');
    await user.shot(prefix + '-matter');
    if (!await user.page.evaluate(() => [...document.querySelectorAll('.matter-file img')].some((image) => image.naturalWidth > 0))) {
      throw new Error('The photo is not shown');
    }
    await user.go(base + '/logbook');
    await user.expect('Fuite du toit (n° 1)');
    await user.press('Ajouter une ligne');
    await user.pick('Rubrique', 'Diagnostics');
    await user.fill('Nom', 'Amiante');
    await user.press('Enregistrer');
    await user.expect('Amiante');
    await user.shot(prefix + '-logbook');
    await archiveMaintenanceDocument(user, condoid, prefix + '-logbook');
  });

  await step(prefix + ': works plan', async () => {
    await call('POST', base + '/meeting/assembly', { label: 'Assemblée des travaux', type: 'ordinary', date: new Date(Date.now() + 50 * DAY).toISOString(), place: 'Salle des fêtes' });
    await user.go(base + '/worksplan');
    await user.press('Prévoir des travaux');
    await user.fill('Nom', 'Ravalement');
    await user.fill('Coût', 12000);
    await user.press('Enregistrer');
    await user.expect('Ravalement');
    await user.press('Soumettre le plan à une assemblée');
    await user.shot(prefix + '-worksplan-form');
    await user.press('Enregistrer');
    await user.expect("Le plan est à l'ordre du jour de Assemblée des travaux.");
    if (prefix === 'condominium') {
      await user.press('Créer le budget');
      await user.press('Enregistrer');
      await user.expect('Votés');
    }
    await user.shot(prefix + '-worksplan');
    await archiveMaintenanceDocument(user, condoid, prefix + '-worksplan');
  });

  await step(prefix + ': meters, calendar, poll and letter', async () => {
    await user.go(base + '/meters');
    await user.press('Ajouter un compteur');
    await user.fill('Numéro', 'EF-1');
    await user.pick(place.label, place.name);
    await user.press('Enregistrer');
    await call('POST', base + '/meters/readings', { date: day(-30), values: [{ meter: (await call('GET', base + '/meters'))[0]._id, value: 10 }] });
    await user.go(base + '/calendar');
    await user.go(base + '/meters');
    await user.press('Noter les relevés');
    await user.fill(place.reading + ' - EF-1', 25.5);
    await user.shot(prefix + '-readings');
    await user.press('Enregistrer');
    await user.expect('15,5');
    const readings = path.join(data, prefix + '-readings.csv');
    writeFileSync(readings, 'Numéro;Type;Index\r\nEF1;Eau froide;30,125\r\nEG9;;900\r\n');
    await user.press('Importer un fichier');
    await user.upload('Tableur', readings);
    await user.expect('La date manque');
    await user.fill('Jour des relevés sans date', new Date(day(0)).toLocaleDateString('fr-FR', { timeZone: 'UTC' }));
    await user.expect('1 relevé(s) à enregistrer');
    await user.pick('Type des nouveaux compteurs sans type', 'Eau froide');
    await user.expect('2 relevé(s) à enregistrer, 1 nouveau(x) compteur(s)');
    await user.shot(prefix + '-readings-import');
    await user.press('Importer');
    await user.expect('2 relevé(s) enregistré(s)');
    await user.expect('30,125');
    await user.shot(prefix + '-meters');
    if (prefix === 'condominium') {
      // Without calling the services: only the forms
      const values = execFileSync(process.execPath, ['--input-type=module', '-e', "import { encrypt } from './services/mail/secrets.js'; console.log(encrypt({ company: 'Exploitant du Test', client: 'c', secret: 's' }));"], { cwd: server, env, encoding: 'utf8' }).trim().split('\n').pop();
      await db.collection('modules').updateOne({ _id: 'grdf' }, { $set: { on: true, values } }, { upsert: true });
      await db.collection('modules').updateOne({ _id: 'consoapi' }, { $set: { on: true } }, { upsert: true });
      for (const [type, number] of [['gas', 'GAZ-1'], ['electricity', 'LINKY-1']]) {
        await call('POST', base + '/meters', { type, number });
      }
      await user.go(base + '/calendar');
      await user.go(base + '/meters');
      const open = (number) => user.page.evaluate((number) => [...document.querySelectorAll('tr')].find((row) => row.innerText.includes(number)).querySelector('[title="Relever automatiquement"]').click(), number);
      await user.expect('LINKY-1');
      await open('GAZ-1');
      await user.fill('Point de comptage (PCE)', '09999999900617');
      await user.fill('Nom du titulaire, comme sur la facture', 'SDC du Test');
      await user.expect('SDC du Test (…), titulaire du contrat de gaz du point de comptage (PCE) 09999999900617');
      await user.shot('meter-gas');
      await user.press('Annuler');
      await open('LINKY-1');
      await user.expect('https://conso.boris.sh');
      await user.shot('meter-linky');
      await user.press('Annuler');
      // Once the operator has a contract with Enedis. What Enedis answers is given by the test: nothing goes there
      await db.collection('modules').updateOne({ _id: 'enedis' }, { $set: { on: true, values } }, { upsert: true });
      await user.go(base + '/calendar');
      await user.go(base + '/meters');
      await user.expect('LINKY-1');
      await open('LINKY-1');
      await user.expect('Continuer vers Enedis');
      await user.fill('Point de livraison (PRM)', '98765432109876');
      await user.shot('meter-enedis');
      const refuse = (request) => {
        const url = new URL(request.url());
        if (!url.hostname.endsWith('enedis.fr')) {
          return request.continue();
        }
        const back = WEB + '/meters/callback?' + new URLSearchParams({ error: 'invalid_request', error_description: 'demande_non_aboutie', state: url.searchParams.get('state') });
        return request.respond({ status: 200, contentType: 'text/html', body: '<script>location.replace(' + JSON.stringify(back) + ')</script>' });
      };
      await user.page.setRequestInterception(true);
      user.page.on('request', refuse);
      try {
        await user.press('Continuer vers Enedis');
        await user.expect("Enedis n'a pas reçu votre accord");
      } finally {
        user.page.off('request', refuse);
        await user.page.setRequestInterception(false);
      }
      await user.shot('meter-refused');
      await user.press('Compteurs');
      await user.expect('LINKY-1');
      await user.fill('Du', new Date(day(-30)).toLocaleDateString('fr-FR', { timeZone: 'UTC' }));
      await user.fill('Part fixe', 30);
      await user.press('Calculer');
      await user.expect('100 %');
      await user.shot(prefix + '-heating');
      await user.press('Créer la clé de répartition');
      await user.press('Enregistrer');
      await user.expect('La clé est prête');
    }
    await user.go(base + '/calendar');
    await user.press('Ajouter une date');
    await user.fill('Nom', 'Fête des voisins');
    await user.press('Enregistrer');
    await user.expect('Fête des voisins');
    await user.shot(prefix + '-calendar');
    await user.press('Semaine');
    await user.expect('Fête des voisins');
    await user.shot(prefix + '-calendar-week');
    await user.press('Mois');
    await user.expect('Fête des voisins');
    await user.shot(prefix + '-calendar-month');
    await user.press('Liste');
    await user.go(base + '/poll');
    await user.press('Nouveau sondage');
    await user.fill('Question', 'Quelle couleur ?');
    await user.fill('Réponses', 'Bleu\nRouge');
    await user.press('Enregistrer');
    await user.expect('Quelle couleur ?');
    await user.shot(prefix + '-poll');
    await user.go(base + '/letters');
    await user.pick('Modèle', 'Accès au logement');
    await user.pick('Destinataires', place.person);
    await user.page.keyboard.press('Escape');
    await user.shot(prefix + '-letter');
    await keepDocument(condoid, prefix + '-letter', () => user.press('Créer les lettres'));
    await user.expect('Lettres à envoyer');
  });

  await step(prefix + ': late payments', async () => {
    await user.go(base + '/late?target=' + place.late);
    await user.shot(prefix + '-late');
    await (await user.page.$('.v-expansion-panel-title')).click();
    await wait(400);
    await user.shot(prefix + '-late-details');
    await user.press('Mise en demeure');
    await keepDocument(condoid, prefix + '-formalnotice', () => user.press('Oui'));
    await user.expect('Mise en demeure');
    // As if it was sent some days ago
    const { target } = await db.collection('reminders').findOne({ condo: new ObjectId(condoid), kind: 'formal' });
    const { lines } = await call('GET', base + '/late/' + target);
    const claimed = new Date(new Date(lines[0].duedate).getTime() + DAY);
    await db.collection('reminders').updateMany({ target, kind: 'formal' }, { $set: { date: claimed } });
    await user.go(base + '/late?target=' + place.late);
    await (await user.page.$('.v-expansion-panel-title')).click();
    await user.press('Intérêts de retard');
    // Supply a test rate when the server does not yet know the latest half-year.
    const rates = await user.page.$$eval('.v-dialog .v-input label', labels =>
      [...new Set(labels.map(label => label.innerText.trim()).filter(text => text.startsWith('Taux légal du semestre ')))]);
    for (const label of rates) await user.fill(label, '3');
    await user.shot(prefix + '-interest-dates');
    await user.press('Enregistrer');
    await user.expect('seront ajoutés à ce que doit cette personne');
    await user.shot(prefix + '-interest');
    await user.press('Oui');
    await wait(500);
    if (await db.collection('latefees').countDocuments({ target }) !== 1) {
      throw new Error('The interest is not added');
    }
    await user.expect('Intérêts et frais ajoutés');
    await wait(400);
    await user.shot(prefix + '-late-fees');
    await user.go(base + '/dashboard');
    await user.expect('Premiers pas');
    await user.shot(prefix + '-guide');
    // On a phone, the menu is behind a button
    await user.page.setViewport({ width: 390, height: 800, isMobile: true, hasTouch: true });
    await user.go(base + '/matters');
    await user.page.waitForSelector('.v-toolbar__extension .trail', { visible: true });
    await user.press('Ouvrir le menu');
    await user.expect('Quotidien');
    await user.shot(prefix + '-phone');
    await user.page.setViewport({ width: 1400, height: 1000 });
    await user.go(base + '/dashboard');
    await user.page.waitForSelector('.app-bar .trail', { visible: true });
  });
}

/** VAT, tax forms, documents of the leases and every page of an SCI. */
async function useCompany(user, call, hoa) {
  let sci;
  let company;
  let lease;
  await step('SCI with VAT', async () => {
    const created = await call('POST', '/hoa/' + hoa._id + '/sci', { name: 'SCI des Roses', company: { regime: 'is', siren: '732829320', capital: 1000, manager: 'Camille Test', address, vat: 'quarter' }, exercise: { fromdate: (YEAR - 1) + '-01-01', todate: (YEAR - 1) + '-12-31' }, associates: [{ firstname: 'Camille', lastname: 'Test', email: 'manager@example.com', shares: 60 }, { firstname: 'Alix', lastname: 'Test', shares: 40 }] });
    company = created._id;
    sci = '/condominium/' + company;
    await user.go(sci + '/details?tab=properties');
    await user.press('Ajouter un bien');
    await user.fill('Libellé', 'Appartement rue du Test');
    await user.fill('Surface', 45);
    await user.fill('Rue', '2 rue du Test');
    await user.fill('Code Postal', '67000');
    await user.fill('Ville', 'Strasbourg');
    await user.press('Enregistrer');
    const shop = await call('POST', sci + '/sci/property', { label: 'Boutique', type: 'commercial', address, purchasedate: (YEAR - 1) + '-01-01' });
    const flat = (await call('GET', sci + '/sci/properties')).find(({ type }) => type === 'dwelling');
    const tenants = [{ firstname: 'Tom', lastname: 'Locataire', email: 'tom@example.com' }];
    lease = await call('POST', sci + '/sci/lease', { property: flat._id, tenants, startdate: YEAR + '-01-01', rent: 600, charges: 60, deposit: 600, index: { type: 'IRL', quarter: (YEAR - 1) + '-T3', value: 145 } });
    const commercial = await call('POST', sci + '/sci/lease', { property: shop._id, tenants, business: { name: 'Boutique du Test SARL', siren: '552100554' }, startdate: (YEAR - 1) + '-01-01', rent: 1000, charges: 100, deposit: 0, vat: 20 });
    await call('POST', sci + '/sci/operation', { category: 'rent', label: 'Loyer', date: (YEAR - 1) + '-01-10', amount: 1320, lease: commercial._id });
    await user.go(sci + '/lease/' + commercial._id);
    await keepDocument(company, 'invoice', () => user.press('Facture'));
    await user.press('Facture électronique (Factur-X, PDF)');
    await user.shot('lease-vat');
    await user.press('Modifier');
    await user.expect('Envoyer les factures à la plateforme automatiquement');
    await user.press('Annuler');
    // The tenant has the first invoice, already paid: a credit note reduces it
    const { calls: [first] } = await call('GET', sci + '/sci/lease/' + commercial._id);
    await call('PUT', sci + '/sci/lease/' + commercial._id + '/terms', { date: first.fromdate, rent: 900, charges: 100 });
    // The page is read again
    await user.go(sci + '/dashboard');
    await user.go(sci + '/lease/' + commercial._id);
    await user.expect('Avoir - ' + first.period);
    await keepDocument(company, 'creditnote', () => user.press('Avoir'));
    await user.shot('lease-creditnote');
    await user.go(sci + '/result?tab=vat');
    await user.expect('TVA à payer');
    await user.shot('vat');
    await user.press('La déclaration est envoyée');
    await user.press('Oui');
    await user.expect('Déclarée');
    // An invoice of the declared period: its VAT is in the next return
    await call('POST', sci + '/sci/operation', { category: 'repairs', label: 'Facture oubliée', date: (YEAR - 1) + '-01-20', amount: 240, vat: 40, property: shop._id });
    await user.go(sci + '/dashboard');
    await user.go(sci + '/result?tab=vat');
    await user.expect('oubliée dans les déclarations précédentes');
    await user.shot('vat-late');
    await user.press('Liasse fiscale');
    await user.expect('2033-B');
    await user.shot('forms');
    await user.press('Rentabilité');
    await user.expect('Rendement net');
    await user.shot('profitability');
  });

  await step('documents of a lease', async () => {
    await user.go(sci + '/lease/' + lease._id);
    await user.press('Contrat de location');
    for (const [label, value] of [['Période de construction', '1975 à 1989'], ['Nombre de pièces principales', 2], ['Équipements', 'Cuisine équipée'], ['Fait à', 'Strasbourg']]) {
      await user.fill(label, value);
    }
    await user.shot('lease-form');
    await keepDocument(company, 'lease', () => user.press('Enregistrer'));
    await user.go(sci + '/lease/' + lease._id);
    await user.press('Acte de cautionnement');
    await user.fill('Prénom et nom de la caution', 'Lou Caution');
    await user.fill('Adresse de la caution', '3 rue du Test, 67000 Strasbourg');
    await keepDocument(company, 'guarantee', () => user.press('Enregistrer'));
    await keepDocument(company, 'insurance', () => user.press("Demande d'attestation d'assurance"));
    await user.press('Mise en demeure');
    await keepDocument(company, 'formalnotice', () => user.press('Enregistrer'));
    for (const [button, name] of [["État des lieux d'entrée", 'inspection-in'], ['État des lieux de sortie', 'inspection-out']]) {
      await user.press(button);
      await user.shot(name);
      await user.press('Enregistrer');
      await keepDocument(company, name, () => user.press('Créer le document'));
    }
    await user.shot('lease');
  });

  await step('building with several properties, and their contracts', async () => {
    await user.go(sci + '/details?tab=properties');
    await user.press('Ajouter un immeuble');
    await user.expect('Tantièmes');
    await user.shot('building-form');
    await user.press('Annuler');
    const lots = [
      { label: 'Immeuble - cabinet', type: 'commercial', area: 60, share: 400 }, { label: 'Immeuble - boutique', type: 'commercial', area: 60, share: 400 },
      { label: 'Immeuble - parking', type: 'parking', share: 50 }, { label: 'Immeuble - studio', type: 'dwelling', area: 25, share: 150 }
    ];
    await call('POST', sci + '/sci/building', { label: 'Immeuble rue du Test', address, purchasedate: YEAR + '-01-01', lots });
    await user.go(sci + '/dashboard');
    await user.go(sci + '/details?tab=properties');
    await user.expect("40 % de l'immeuble");
    await user.shot('building');
    await user.go(sci + '/details?tab=loans');
    await user.press('Ajouter');
    await user.pick('Bien ou immeuble', "Immeuble rue du Test (tout l'immeuble)");
    await user.shot('building-loan');
    await user.press('Annuler');
    await user.go(sci + '/operations');
    await user.press('Ajouter');
    await user.pick('Catégorie', 'Achat');
    await user.pick('Clé de répartition', "Immeuble rue du Test (tout l'immeuble)");
    await user.shot('building-purchase');
    await user.press('Annuler');
    const properties = await call('GET', sci + '/sci/properties');
    const tenants = [{ firstname: 'Tom', lastname: 'Locataire', email: 'tom@example.com', phone: '06 12 34 56 78' }];
    const contracts = [
      ['professional', 0, { 'Activité autorisée dans les locaux': 'Cabinet d\'architecte' }], ['commercial', 1, { 'Activité autorisée dans les locaux': 'Librairie' }], ['shortterm', 1, { 'Activité autorisée dans les locaux': 'Vente éphémère' }, (YEAR + 3) + '-12-31'],
      ['parking', 2, {}], ['other', 3, { 'Usage du bien': 'Résidence secondaire' }]
    ];
    for (const [kind, index, values, enddate] of contracts) {
      const property = properties.find(({ label }) => label === lots[index].label)._id;
      const { _id } = await call('POST', sci + '/sci/lease', { property, kind, tenants, startdate: (YEAR + 1) + '-01-01', ...(enddate && { enddate }), rent: 300, charges: 20, deposit: 300, index: { type: 'ILC', quarter: (YEAR - 1) + '-T3', value: 135 } });
      await user.go(sci + '/lease/' + _id);
      await user.expect('Aucun contrat archivé');
      if (kind === 'commercial') {
        await user.expect('06 12 34 56 78');
        await user.shot('lease-new');
      }
      await user.press('Générer le bail');
      for (const [label, value] of Object.entries(values)) {
        await user.fill(label, value);
      }
      await user.shot('lease-form-' + kind);
      await keepDocument(company, 'lease-' + kind, () => user.press('Enregistrer'));
      if (kind === 'commercial') {
        const file = path.join(data, 'external-lease.pdf');
        writeFileSync(file, createInvoicePDF({ lines: ['Loyer mensuel : 450 EUR', 'Charges : 40 EUR'] }));
        await user.go(sci + '/lease/' + _id);
        await user.press('Déposer un bail');
        await user.upload('Fichier', file);
        await user.press('Enregistrer');
        await user.expect('PDF archivé');
        await user.press('Vérifier le loyer et les charges');
        await user.expect('Appliqué à partir du');
        await user.press('Annuler');
        const unchanged = await call('GET', sci + '/sci/lease/' + _id);
        if (unchanged.current.rent !== 300 || unchanged.current.charges !== 20) throw new Error('Import changed lease terms');
      }
      await call('DELETE', sci + '/sci/lease/' + _id);
    }
  });

  await step('rent and charges updated together', async () => {
    const place = await call('POST', sci + '/sci/property', { label: 'Studio du Test', type: 'dwelling', address });
    const { _id } = await call('POST', sci + '/sci/lease', { property: place._id, tenants: [{ firstname: 'Ada', lastname: 'Locataire' }], startdate: (YEAR - 1) + '-01-01', rent: 500, charges: 50, deposit: 500, index: { type: 'IRL', quarter: (YEAR - 2) + '-T3', value: 144.51 } });
    const cost = await call('POST', sci + '/sci/operation', { category: 'property_tax', label: 'Taxe', date: (YEAR - 1) + '-10-15', amount: 900, recoverable: 720, property: place._id });
    await user.go(sci + '/rentals');
    await user.shot('rentals-actions');
    await user.press('Actualiser le loyer et les charges');
    await user.expect('Appliqué à partir du');
    await user.press('Annuler');
    // The same address would not open the page again
    await user.go(sci + '/dashboard');
    await user.go(sci + '/lease/' + _id + '?action=adjust');
    await user.expect('soit 60,00 € par mois');
    await user.fill("Valeur de l'indice", 145.77);
    await user.expect('Nouveau loyer : 504,36 €, au lieu de 500,00 €');
    await user.fill('Provision pour charges', 60);
    await user.shot('lease-adjust');
    await keepDocument(company, 'revision', () => user.press('Enregistrer'));
    await user.go(sci + '/dashboard');
    await user.go(sci + '/lease/' + _id + '?action=settle');
    await user.expect('Compare les provisions');
    await user.press('Annuler');
    await user.expect('504,36');
    await user.shot('lease-adjusted');
    await call('PUT', sci + '/sci/lease/' + _id, { kind: 'empty', tenants: [{ firstname: 'Ada', lastname: 'Locataire' }], paymentday: 1, deposit: 500, aid: { office: 'caf', claimnumber: '1234567', direct: true, amount: 200 } });
    await user.go(sci + '/dashboard');
    await user.go(sci + '/lease/' + _id);
    await user.expect('Loyers impayés à signaler');
    await user.shot('lease-aid');
    await user.press('Marquer comme signalé');
    await user.expect('Montants manquants à ce jour');
    await user.press('Modifier');
    await user.expect('Versée directement au propriétaire');
    await user.shot('lease-aid-form');
    await user.press('Annuler');
    await keepDocument(company, 'notice-aid', () => user.press("Avis d'échéance"));
    await call('DELETE', sci + '/sci/lease/' + _id);
    await call('DELETE', sci + '/sci/operation/' + cost._id);
    await call('DELETE', sci + '/sci/property/' + place._id);
  });

  await step('rural lease', async () => {
    await call('POST', sci + '/sci/property', { label: 'Terres du Test', type: 'other', address });
    await user.go(sci + '/rentals');
    await user.press('Ajouter un bail');
    await user.pick('Bien', 'Terres du Test');
    await user.pick('Type de bail', 'Bail rural');
    await user.expect('Mois de paiement');
    await user.pick('Mois de paiement', 'novembre');
    await user.page.keyboard.press('Escape');
    await user.fill('Loyer annuel (fermage)', 3000);
    await user.fill('Prénom', 'Ferdinand');
    await user.fill('Nom', 'Fermier');
    await user.pick('Indice de révision', 'Indice national des fermages');
    await user.fill("Année de l'indice", YEAR);
    await user.fill("Valeur de l'indice", 127.04);
    await user.shot('rural-form');
    await user.press('Enregistrer');
    await user.expect('Syncoop ne rédige pas les baux ruraux');
    await user.expect('Fin des neuf ans');
    await user.shot('rural-lease');
    const { _id } = (await call('GET', sci + '/sci/leases')).find(({ kind }) => kind === 'rural');
    await call('DELETE', sci + '/sci/lease/' + _id);
  });

  await step('nothing left to do, and unknown pages', async () => {
    const { hoa: owner } = await db.collection('condominiums').findOne({ _id: new ObjectId(company) });
    const isShining = () => user.page.$('.top-logo-halo').then(Boolean);
    await user.go(sci + '/dashboard');
    if (await isShining()) {
      throw new Error('The halo shines, and something is left to do');
    }
    // Only the answer changes: nothing is waiting anymore
    const answer = (request) => request.method() === 'GET' && request.url().endsWith('/tasks')
      ? request.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ tasks: [], suggestions: [] }) }) : request.continue();
    await user.page.setRequestInterception(true);
    user.page.on('request', answer);
    try {
      await user.go('/hoa/' + owner + '/settings');
      await user.go(sci + '/dashboard');
      await user.page.waitForSelector('.top-logo-link[title="Tout va bien, respirez."] .top-logo-halo');
      await wait(1600);
      await user.shot('halo');
    } finally {
      user.page.off('request', answer);
      await user.page.setRequestInterception(false);
    }
    await user.go('/nowhere/at/all');
    await user.expect('Petite syncope');
    await user.shot('notfound');
    await user.go(sci + '/dashboard');
    await user.go('/help');
    await user.fill("Rechercher dans l'aide", 'indice fermages');
    await user.expect('Louer des terres à un agriculteur');
    await user.page.click('.v-expansion-panel-title');
    await wait(500);
    await user.expect('Ouvrir la page');
    await user.shot('help-search');
    await user.go('/about');
    await user.expect('Pourquoi « Syncoop » ?');
    await user.expect('saint coop');
    await user.shot('about');
  });

  await step('long list of operations', async () => {
    const { key: category } = (await call('GET', sci + '/sci/categories')).find(({ sign, needs }) => sign < 0 && !needs);
    // Only in the database, so that the accounts of the next steps do not change
    await db.collection('scioperations').insertMany(Array.from({ length: 300 }, (_, index) => ({ condo: new ObjectId(company), long: true, label: 'Opération ' + index, category, amount: 20 + index, state: 'confirmed', date: new Date(Date.now() - index * 10 * DAY) })));
    await user.go(sci + '/operations');
    await user.pick('Année', 'Toutes les années');
    await user.fill('Rechercher', 'operation 319,00');
    await user.expect('1 sur 3');
    await user.expect('Opération 299');
    await user.shot('operations-filter');
    await db.collection('scioperations').deleteMany({ long: true });
    await user.page.reload({ waitUntil: 'networkidle0' });
  });

  await step('operation of an invoice', async () => {
    await user.go(sci + '/operations');
    await user.press('Depuis une facture');
    await user.upload('Fichier de la facture (PDF ou photo)', path.join(data, 'invoice.pdf'));
    await user.press('Enregistrer');
    await user.expect('Lu dans le texte du document');
    await user.pick('Catégorie', 'Entretien');
    await user.shot('sci-invoice');
    await keepDocument(company, 'sci-invoice', () => user.press('Enregistrer'));
    await user.expect('SARL Plomberie Martin - F-2026-0142');
    const { state, document, vat } = await db.collection('scioperations').findOne({ condo: new ObjectId(company), 'invoice.number': 'F-2026-0142' });
    if (state !== 'draft' || !document || vat !== 100) {
      throw new Error('The operation of the invoice is not complete');
    }
  });

  await useManagement(user, call, sci, company, { prefix: 'company', place: { label: 'Bien', name: 'Appartement rue du Test', reading: 'Appartement rue du Test', person: 'Locataire', late: lease._id } });

  await step('reminder by text message', async () => {
    const { hoa: owner } = await db.collection('condominiums').findOne({ _id: new ObjectId(company) });
    // No message leaves: the account is only written in the database
    const script = "import('./services/mail/secrets.js').then(({ encrypt }) => { console.log(encrypt({ key: 'x', sender: 'Test' })); process.exit(); })";
    const credentials = execFileSync(process.execPath, ['-e', script], { env, cwd: path.resolve(import.meta.dirname, '..'), encoding: 'utf8' }).trim().split('\n').pop();
    await db.collection('connectors').insertOne({ condo: owner, kind: 'sms', provider: 'brevo', credentials, test: false, updated: new Date() });
    await db.collection('scileases').updateMany({ condo: new ObjectId(company) }, { $set: { 'tenants.0.phone': '06 12 34 56 78' } });
    await user.go(sci + '/dashboard');
    await user.go(sci + '/late?target=' + lease._id);
    await (await user.page.$('.v-expansion-panel-title')).click();
    await wait(400);
    await user.press('Relance amiable');
    await user.expect('+33 ••• 78');
    await user.pick('Envoyer par', 'E-mail et SMS');
    await user.shot('sms-late');
    await user.press('Non');
    await user.go('/hoa/' + owner + '/settings');
    await user.press('Courriers');
    await user.expect('Brevo');
    await user.shot('sms-settings');
  });

  await step('balance sheet of an SCI', async () => {
    await user.go(sci + '/accounting');
    await user.expect('Bilan et compte de résultat');
    await user.press('Bilan et compte de résultat');
    await user.pick('Exercice comptable', String(YEAR));
    await user.expect('Prévisionnel à la clôture');
    await user.shot('statements-sci');
    await printStatements(user, company, 'statements-sci', 'Partager avec les associés');
  });

  await step('opening balances of an SCI', async () => {
    await user.go(sci + '/result?tab=accounts');
    await user.pick('Exercice comptable', String(YEAR - 1));
    await user.press('Soldes de reprise');
    await user.fill('Banque', 5000);
    await user.shot('opening');
    await user.press('Enregistrer');
    if (await db.collection('accountingentries').countDocuments({ condo: new ObjectId(company), type: 'opening' }) === 0) {
      throw new Error('The opening balances are not recorded');
    }
  });

  await step('pages of an SCI', async () => {
    for (const page of ['dashboard', 'details', 'details?tab=associates', 'details?tab=loans', 'rentals', 'operations', 'bank', 'debits', 'payments', 'einvoices', 'einvoices?tab=out', 'mail', 'deadlines', 'result?tab=assets', 'accounting', 'meeting', 'document', 'task']) {
      await user.go(sci + '/' + page);
      await user.shot('sci-' + page.replace(/\W+/g, '-'));
    }
  });
}

/** Furnished and tourist rentals of an owner in their own name. */
async function useOwner(user, call) {
  let owner;
  let base;
  await step('owner: creation and lease', async () => {
    await db.collection('users').updateOne({ username: 'manager' }, { $set: { 'contact.address': address } });
    // Starting from the personal dashboard, without selecting an organisation
    await user.go('/user/create/owner');
    for (const [label, value] of [["Nom de l'activité", 'Meublés du Test'], ['Prénom', 'Camille'], ['Nom', 'Test'],]) {
      await user.fill(label, value);
    }
    await user.press("Utiliser l'adresse de mon profil utilisateur");
    const getName = () => user.page.$$eval('main .v-text-field', (list) => list.find((item) => item.innerText.includes('Nom du propriétaire')).querySelector('input').value);
    if (await getName() !== 'Camille Test') {
      throw new Error('The name of the owner is not filled in');
    }
    await user.fill('Nom du propriétaire', 'Camille Test et Alix Test');
    await user.page.$eval('main .v-checkbox input', (box) => box.click());
    await user.shot('owner-create');
    await user.press('Créer');
    const { _id } = await db.collection('condominiums').findOne({ name: 'Meublés du Test' });
    owner = _id.toString();
    base = '/condominium/' + owner;
    // The icon of a card opens the same page as its button: the organisation, then the activity
    const { hoa } = await db.collection('condominiums').findOne({ name: 'Meublés du Test' });
    await user.go('/user/dashboard');
    for (const path of ['/hoa/' + hoa + '/dashboard', base]) {
      // Both dashboards contain the activity link. Wait for the previous dashboard to leave.
      const icon = await user.page.waitForSelector(`main a.link-card-icon[href="${path}"]`, { visible: true });
      await icon.evaluate(link => link.click());
      await user.page.waitForFunction((path) => location.pathname.startsWith(path), {}, path);
      if (path !== base) await user.page.waitForSelector(`main a.link-card-icon[href="${path}"]`, { hidden: true });
    }
    await user.shot('owner-from-icon');
    const options = await call('GET', '/hoa/list?options=true');
    if (options.personalEnabled) {
      const personal = options.hoas.find(item => item._id === String(hoa));
      if (!personal?.personal) throw new Error('The activity is outside the personal space');
      await user.go('/user/create/sci');
      await user.expect('Mon espace personnel');
      if (await user.page.$('main .v-checkbox input')) throw new Error('The personal space already has an agreement');
      if ((await call('GET', '/hoa/list')).length !== options.hoas.length) throw new Error('Opening the form created another organisation');
    }
    await call('POST', base + '/sci/property', { label: 'Studio', type: 'dwelling', address, tourism: { mainhome: true, limit: 90 } });
    await user.go(base + '/rentals');
    await user.press('Ajouter un bail');
    await user.pick('Type de bail', 'Bail mobilité');
    await user.expect('Sans dépôt de garantie');
    await user.shot('owner-lease-form');
    await user.press('Annuler');
    const [{ _id: property }] = await call('GET', base + '/sci/properties');
    const tenants = [{ firstname: 'Tom', lastname: 'Locataire', email: 'tom@example.com' }];
    const lease = await call('POST', base + '/sci/lease', { property, kind: 'mobility', tenants, startdate: (YEAR - 1) + '-01-01', enddate: (YEAR - 1) + '-06-30', rent: 700, charges: 50, flatcharges: true, deposit: 0 });
    await user.go(base + '/lease/' + lease._id);
    await user.expect('Bail mobilité');
    await user.press('Contrat de location');
    await user.pick('Motif du bail mobilité', 'Stage');
    for (const [label, value] of [['Période de construction', '1975 à 1989'], ['Nombre de pièces principales', 1], ['Équipements', 'Cuisine équipée'], ['Fait à', 'Strasbourg']]) {
      await user.fill(label, value);
    }
    await keepDocument(owner, 'owner-lease', () => user.press('Enregistrer'));
    await user.go(base + '/lease/' + lease._id);
    await user.press("État des lieux d'entrée");
    await user.expect('Inventaire du mobilier');
    await user.shot('owner-inspection');
    await user.press('Enregistrer');
    await keepDocument(owner, 'owner-inspection', () => user.press('Créer le document'));
  });

  await step('owner: tourist rentals and taxes', async () => {
    await user.go(base + '/seasonal');
    await user.press('Ajouter un revenu');
    await user.fill('Plateforme', 'Airbnb');
    await user.fill('Nuits', 1);
    await user.fill('Prix des nuits', 100);
    await user.fill('Commission', 15);
    await user.expect('Plateforme établie à l\'étranger');
    await user.fill('Taxe de séjour', 2);
    await user.shot('owner-season-form');
    await user.press('Enregistrer');
    await user.expect('Par plateforme');
    await user.expect("il manque le numéro d'enregistrement");
    await user.expect('Calendrier des séjours');
    await user.expect('Terminés sur la période - nuits : 1');
    await user.shot('owner-seasonal');
    await user.go(base + '/calendar');
    await user.press('Mois');
    await user.expect('Airbnb - ');
    await user.shot('owner-calendar-stays');
    await user.press('Liste');
    await user.go(base + '/result');
    await user.pick('Année', String(YEAR));
    await user.expect('Régime choisi');
    await user.expect('Amortissements déduits');
    await user.shot('owner-taxes');
    await user.press('Liasse fiscale');
    await user.expect('2031');
    await user.shot('owner-forms');
    // An unfurnished house, with its own tax and the estimate of its sale
    const house = await call('POST', base + '/sci/property', { label: 'Villa', type: 'dwelling', address, purchasedate: (YEAR - 10) + '-01-01' });
    const empty = await call('POST', base + '/sci/lease', { property: house._id, kind: 'empty', tenants: [{ firstname: 'Gina', lastname: 'Locataire' }], startdate: YEAR + '-01-01', rent: 900, charges: 0, deposit: 0 });
    await call('POST', base + '/sci/operation', { category: 'rent', label: 'Loyer', amount: 900, date: YEAR + '-01-01', lease: empty._id });
    await call('POST', base + '/sci/operation', { category: 'purchase', label: 'Achat', amount: 100000, date: YEAR + '-01-01', property: house._id });
    await user.go(base + '/rentals');
    await user.go(base + '/result?tab=income');
    await user.pick('Année', String(YEAR));
    await user.expect('Forfait (micro-foncier)');
    await user.expect('630,00');
    await user.shot('owner-income');
    await user.press('Plus-values');
    await user.press('Simuler une vente'); // The last property
    await user.fill('Prix de vente', 250000);
    await user.expect('Une exonération ne vaut que pour la part');
    await user.shot('owner-gain-form');
    await user.press('Enregistrer');
    await user.expect('Taxe sur les plus-values élevées');
    await user.shot('owner-gains');
    await user.go(base + '/details?tab=properties');
    await user.press('Ajouter une photo');
    await user.upload('Photo', path.join(data, 'house.jpg'));
    await user.press('Enregistrer');
    await user.expect('Remplacer');
    await user.shot('owner-picture');
    for (const page of ['dashboard', 'details', 'details?tab=associates', 'details?tab=properties', 'rentals', 'operations', 'deadlines', 'result?tab=accounts', 'result?tab=assets', 'task']) {
      await user.go(base + '/' + page);
      await user.shot('owner-' + page.replace(/\W+/g, '-'));
    }
  });

  await step('owner: joint ownership', async () => {
    const sci = base + '/sci';
    const [first] = await call('GET', sci + '/associates');
    const second = await call('POST', sci + '/associate', { firstname: 'Alix', lastname: 'Test', email: '' });
    await call('POST', sci + '/move', { date: YEAR + '-01-01', from: first._id, to: second._id, count: Math.round(first.total * 0.4), right: 'full' });
    await user.go(base + '/operations');
    await user.press('Ajouter');
    await user.pick('Catégorie', '− Taxe foncière');
    await user.fill('Libellé', 'Taxe foncière');
    await user.fill('Montant', 1000);
    await user.pick('Payé ou encaissé personnellement par', 'Alix Test');
    await user.shot('joint-operation');
    await user.press('Enregistrer');
    await user.expect('personnellement par Alix Test');
    await user.go(base + '/details?tab=associates');
    await user.expect('Camille Test doit 600,00 € à Alix Test.');
    await user.shot('joint-accounts');
    await user.press('Enregistrer le paiement');
    await user.press('Enregistrer');
    await user.expect('Les propriétaires sont à jour entre eux.');
    await user.go(base + '/result?tab=furnished');
    await user.pick('Année', String(YEAR));
    await user.expect('Alix Test (40');
    await user.shot('joint-taxes');
    const { _id: property } = await call('POST', sci + '/property', { label: 'Boutique en indivision', type: 'commercial', address });
    const shop = await call('POST', sci + '/lease', { property, kind: 'commercial', tenants: [{ firstname: 'Tom', lastname: 'Locataire' }], startdate: YEAR + '-01-01', rent: 800, charges: 0, deposit: 0 });
    await user.go(base + '/lease/' + shop._id);
    await user.expect("l'accord de tous les propriétaires");
    await user.shot('joint-lease');
    await keepDocument(owner, 'joint-lease', () => call('POST', sci + '/lease/' + shop._id + '/letter', { kind: 'lease', values: { use: 'Librairie', place: 'Strasbourg' } }));
  });
}

try {
  mkdirSync(env.UPLOAD_DIRECTORY);
  const lines = ['SARL Plomberie Martin', 'SIRET 732 829 320 00074', 'Facture n° F-2026-0142 du 12/01/' + YEAR, 'Total HT 1 000,00', 'TVA 10 % 100,00', 'Total TTC 1 100,00'];
  writeFileSync(path.join(data, 'invoice.pdf'), createInvoicePDF({ lines }));
  writeFileSync(path.join(data, 'invoice.jpg'), drawInvoice(lines.map((line, index) => [line, 80, 120 + 90 * index]), 'image/jpeg'));
  const house = createCanvas(800, 500);
  const drawing = house.getContext('2d');
  [['#8ecae6', 0, 0, 800, 500], ['#2a9d8f', 0, 400, 800, 100], ['#e76f51', 250, 180, 300, 240]].forEach(([colour, ...place]) => {
    drawing.fillStyle = colour;
    drawing.fillRect(...place);
  });
  writeFileSync(path.join(data, 'house.jpg'), house.toBuffer('image/jpeg'));
  mailbox.listen(MAIL_PORT, '127.0.0.1');
  if (output) {
    mkdirSync(output, { recursive: true });
  }
  // The same files as in production
  const vite = 'node_modules/vite/bin/vite.js';
  const build = ended(start(client, vite, 'build', '--outDir', path.join(data, 'web')));
  start(server, 'scripts/dev-db.js', String(DB_PORT), path.join(data, 'db'));
  await waitForPort(DB_PORT);
  const largeDemo = only === 'large' && Number(process.env.PORTFOLIO_SIZE || 300) === 300;
  if (await ended(start(server, 'scripts/dev-seed.js', '--demo')) !== 0) {
    throw new Error('The database is not ready');
  }
  if (largeDemo && await ended(start(server, 'scripts/dev-seed.js', '--demo', '--large')) !== 0) {
    throw new Error('Could not extend the existing demo');
  }
  if (await build !== 0) {
    throw new Error('The client cannot be built');
  }
  start(server, 'index.js');
  start(client, vite, 'preview', '--outDir', path.join(data, 'web'), '--port', String(WEB_PORT), '--strictPort');
  await Promise.all([waitForPort(API_PORT), waitForPort(WEB_PORT)]);
  const mongo = await new MongoClient(env.MONGODB_URI).connect();
  db = mongo.db();
  const { terms, processing } = Object.fromEntries([...readFileSync(path.join(server, 'config.js'), 'utf8').matchAll(/(terms|processing): '([\d-]+)'/g)].map(([, key, value]) => [key, value]));
  browser = await puppeteer.launch({ headless: true, browser: process.env.BROWSER_NAME || 'chrome', ...(process.env.BROWSER_PATH && { executablePath: process.env.BROWSER_PATH }), args: (process.env.BROWSER_ARGUMENTS || '').split(' ').filter(Boolean) });
  if (only === 'firststeps') {
    const username = 'newcomer';
    await api()('POST', '/auth/register', { username, password: PASSWORD, contact: { firstname: 'Lou', lastname: 'Test', email: 'lou@example.com' }, language: 'fr', terms });
    await db.collection('users').updateOne({ username }, { $set: { state: 'active' } });
    const session = await api()('POST', '/auth/login', { username, password: PASSWORD });
    const user = await openPage(JSON.stringify(session));
    const { page } = user;
    await page.setViewport({ width: 375, height: 720 });
    await user.go('/user/dashboard');
    await user.expect('Compléter votre adresse');
    await user.expect('0 sur 3');
    await user.expect('Ajouter une clé');
    await user.expect('votre premier espace');
    await user.press('Masquer');
    await page.reload({ waitUntil: 'networkidle0' });
    if ((await user.text()).includes('votre premier espace')) throw new Error('First steps reopened');
    await user.press('Premiers pas');
    await user.expect('votre premier espace');
    await db.collection('users').updateOne({ username }, { $set: { 'contact.address': address } });
    await page.reload({ waitUntil: 'networkidle0' });
    await user.expect('votre premier espace');
    if ((await user.text()).includes('Compléter votre adresse')) throw new Error('Address still requested');
    await user.expect('1 sur 3');
    await db.collection('users').updateOne({ username }, { $set: { 'twofactor.enabled': true } });
    await page.reload({ waitUntil: 'networkidle0' });
    await user.expect('2 sur 3');
    if ((await user.text()).includes('Ajouter une clé')) throw new Error('Two-factor authentication ignored');
    await db.collection('users').updateOne({ username: 'admin' }, { $set: { 'contact.address': address } });
    const adminSession = await api()('POST', '/auth/login', { username: 'admin', password: 'admin' });
    const admin = await openPage(JSON.stringify(adminSession));
    await admin.go('/user/dashboard');
    await admin.expect('2 sur 3');
    if ((await admin.text()).includes('votre premier espace')) throw new Error('Portfolio is already populated');
    await db.collection('passkeys').insertOne({ user: new ObjectId(adminSession._id), name: 'Test', credential: 'firststeps' });
    await admin.page.reload({ waitUntil: 'networkidle0' });
    await admin.expect('Compte');
    if (/premiers pas|ajouter une clé/i.test(await admin.text())) throw new Error('Completed checklist still visible');
  } else if (only === 'portfolio') {
    const session = await api()('POST', '/auth/login', { username: 'admin', password: 'admin' });
    const user = await openPage(JSON.stringify(session));
    const hoa = await db.collection('hoas').findOne({ name: 'Syndic de démonstration' });
    for (const base of ['/user', '/hoa/' + hoa._id]) {
      await user.go(base + '/dashboard');
      await user.expect('SCI du Rhin');
      await user.fill('Rechercher', 'RESIDENCE lilas');
      await user.expect('1 sur 3');
      await user.press('Mes biens');
      await user.expect('Deux-pièces meublé');
      await user.fill('Rechercher', 'chloe meuble');
      await user.expect('Deux-pièces meublé');
      if ((await user.text()).includes('Studio de vacances')) throw new Error('Unfiltered properties');
      await user.fill('Rechercher', 'introuvable');
      await user.expect('Aucun bien ne correspond');
      await user.press('Mes structures');
      await user.expect('1 sur 3');
      await user.fill('Rechercher', 'introuvable');
      await user.expect('Aucune structure ne correspond');
    }
  } else if (only === 'contract') {
    const session = await api()('POST', '/auth/login', { username: 'admin', password: 'admin' });
    const user = await openPage(JSON.stringify(session));
    const call = api(session.accessToken);
    const hoa = await call('POST', '/hoa', { name: 'Syndic test', address, processing, profile: 'professional', siren: '732829320' });
    const base = '/hoa/' + hoa._id;
    const condo = await call('POST', base + '/condominium', { condo: { name: 'Parc Monceau', region: 'fr', unit_surface: 'meter', unit_money: 'euro' }, estatesets: [{ type: 'building', address }], nbestates: 1, exercise: { fromdate: YEAR + '-01-01' } });
    const m = await call('POST', base + '/office/record', { kind: 'mandate', condo: condo._id, title: 'Forfait annuel', date: YEAR + '-01-01', end: YEAR + '-12-31', annual: 2400, rate: 20, visits: 4, interval: 3 });
    const url = base + '/office/record/' + m._id + '/contract';
    const { fields, numeric } = await call('GET', url);
    const values = Object.fromEntries(Object.keys(Object.assign({}, ...Object.values(fields))).map(key => [key, numeric.includes(key) ? 10 : 'Exemple']));
    values.meeting = YEAR + '-01-01';
    const { preview } = await call('POST', url, { version: 1, values });
    await call('POST', url, { version: 1, values, preview });
    await user.go(base + '/office?section=mandate');
    await user.expect('Forfait annuel');
    await user.page.click('main .v-list-item');
    await user.press('Contrat de syndic');
    await user.press('Générer le contrat');
    await user.page.waitForSelector('iframe[title="Aperçu du contrat"]');
    await user.page.click('.v-overlay--active:last-child input[type="checkbox"]');
    await user.press('Archiver dans la GED');
    const { history } = await call('GET', url);
    if (history.length !== 2) throw new Error('Missing archived contract');
    const building = '/condominium/' + condo._id;
    const [lot] = await call('GET', building + '/estates');
    await call('POST', building + '/estate/' + lot._id + '/owner', { type: 'user', user: { email: 'alice@example.com' } });
    const meeting = await call('POST', building + '/meeting/assembly', { label: 'AG', type: 'ordinary', date: day(40) + 'T18:00:00Z' });
    const assembly = building + '/meeting/assembly/' + meeting._id;
    await call('POST', base + '/office/record/' + m._id + '/agenda', { assembly: meeting._id, version: 1 });
    await call('PUT', assembly + '/state', { state: 'published' });
    await call('POST', assembly + '/convocation', { contract: history[0]._id });
    const { participants } = await call('GET', assembly);
    for (const suffix of ['', '?owner=' + participants[0].owner]) {
      await user.go('/pdf' + building + '/meeting/' + meeting._id + '/convocation' + suffix);
      await user.page.waitForSelector('#convocation .contract');
      await user.expect(history[0].model + ' · v2');
    }
  } else if (only === 'large') {
    const session = await api()('POST', '/auth/login', { username: 'admin', password: 'admin' });
    const user = await openPage(JSON.stringify(session));
    const call = api(session.accessToken);
    const hoa = await db.collection('hoas').findOne({ name: 'Syndic de démonstration' });
    const size = Number(process.env.PORTFOLIO_SIZE || 300);
    const base = '/hoa/' + hoa._id;
    const condo = largeDemo ? await db.collection('condominiums').findOne({ name: 'Grand Parc' }) : await call('POST', base + '/condominium', { condo: { name: 'Grand Parc', region: 'fr', unit_surface: 'meter', unit_money: 'euro' },
      estatesets: [{ type: 'building', address }], nbestates: size, exercise: { fromdate: new Date(YEAR, 0, 1).toISOString() } });
    const company = await db.collection('condominiums').findOne({ name: 'SCI du Rhin' });
    const building = { _id: new ObjectId(), condo: company._id, label: 'Grande résidence', address };
    await db.collection('scibuildings').insertOne(building);
    const properties = Array.from({ length: size }, (_, i) => ({ _id: new ObjectId(), condo: company._id, label: 'Logement ' + (i + 1), type: 'dwelling', building: building._id }));
    await db.collection('sciproperties').insertMany(properties);
    const example = await db.collection('scileases').findOne({ condo: company._id });
    await db.collection('scileases').insertMany(properties.map((property, i) => ({
      ...example, _id: new ObjectId(), property: property._id, num: i + 100, tenants: [{ firstname: 'Lou', lastname: 'Test' + (i + 1) }]
    })));
    const sci = '/condominium/' + company._id;
    const checkTable = async () => {
      await user.page.waitForFunction(() => document.querySelectorAll('main .v-table tbody tr').length === 25, { timeout: 8000 });
    };
    await user.go('/condominium/' + condo._id + '/details');
    await checkTable();
    await user.fill('Rechercher', String(size));
    await user.expect('1 sur ' + size);
    if (largeDemo) {
      await user.go('/hoa/' + condo.hoa + '/dashboard');
      await user.press('Suivi du cabinet');
      await user.expect('300');
      await user.press('Mandats');
      await user.expect('Ajouter');
      await user.press('Visites');
      await user.expect('Contrôle des accès aux trois bâtiments');
      await user.shot('large-office');
      const cabinet = '/hoa/' + condo.hoa;
      const second = await call('POST', cabinet + '/condominium', { condo: { name: 'Grand Lac', region: 'fr', unit_surface: 'meter', unit_money: 'euro' },
        estatesets: [{ type: 'building', address }], nbestates: size, exercise: { fromdate: YEAR + '-01-01' } });
      const start = Date.now();
      const overview = await call('GET', cabinet + '/office');
      if (overview.lots.length !== size * 2) throw new Error('Incomplete office portfolio');
      console.log('Office overview for two buildings of ' + size + ' lots in ' + (Date.now() - start) + ' ms');
      await user.go(cabinet + '/dashboard');
      await user.press('Mandats');
      await user.press('Importer');
      const file = path.join(data, 'mandates.csv');
      writeFileSync(file, 'Structure;Mandat;Début;Fin;Forfait;TVA;Mois;Visites\n' + second._id + ';Contrat Grand Lac;' + YEAR + '-01-01;' + YEAR + '-12-31;17500;20;3;4');
      await user.upload('CSV / Excel', file);
      await user.expect('Importer (1)');
      await user.press('Importer (1)');
      await user.page.waitForSelector('.v-dialog', { hidden: true });
      await user.expect('Contrat Grand Lac');
      await user.press('Suivi du cabinet');
      await user.expect('600');
      await user.page.evaluate(() => [...document.querySelectorAll('main .v-card')].find(card => card.innerText.trim().match(/^Lots\s+600$/))?.click());
      await user.expect('Tout sélectionner');
      await user.page.$eval('main .v-list-item input[type=checkbox]', box => box.click());
      await user.expect('Planifier les visites (1)');
      await user.fill('Intitulé', 'Contrôle compteur');
      await user.press('Planifier les visites (1)');
      await user.press('Visites');
      await user.expect('Contrôle compteur');
    }
    await user.go(base + '/dashboard');
    await user.press('Mes biens');
    await user.expect('Grande résidence');
    await user.fill('Rechercher', 'Logement ' + size);
    await user.expect('Grande résidence');
    if (await user.page.$('main .v-expansion-panel-title')) throw new Error('Large building exposes its lots');
    await user.go(sci + '/building/' + building._id);
    await checkTable();
    await user.fill('Rechercher', 'Test' + size);
    await user.expect('Logement ' + size);
    await user.go(sci + '/rentals');
    await user.fill('Rechercher', 'Test' + size);
    await user.expect('Logement ' + size);
    await user.press('Cartes');
    await user.page.reload({ waitUntil: 'networkidle0' });
    await user.page.waitForSelector('main .card-grid .v-card');
    await user.press('Tableau');
    await user.go(sci + '/details?tab=properties&property=' + properties.at(-1)._id);
    await user.page.waitForSelector('#property-' + properties.at(-1)._id);
  } else if (only === 'agency') {
    const visitor = await openPage();
    await visitor.go('/home');
    await visitor.expect('Pour les mandataires immobiliers');
    await visitor.page.waitForFunction(() => {
      const cards = [...document.querySelectorAll('.kinds > *')];
      const agent = cards.at(-2);
      const agency = cards.at(-1);
      return !document.querySelector('.kinds a') && agent?.innerText.includes('mandataires immobiliers') && agency.innerText.includes('Pour les agences') &&
        agent.offsetTop === agency.offsetTop && agent.offsetLeft < agency.offsetLeft;
    });
    const showAgents = () => visitor.page.$eval('.kinds > :nth-last-child(2)', card => card.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await showAgents();
    await visitor.shot('home-agents');
    await visitor.page.setViewport({ width: 390, height: 844 });
    await visitor.page.waitForFunction(() => {
      const [agent, agency] = [...document.querySelectorAll('.kinds > *')].slice(-2);
      return !document.querySelector('.kinds a') && agent.offsetTop < agency.offsetTop && agent.offsetLeft === agency.offsetLeft &&
        agent.scrollWidth <= agent.clientWidth + 1;
    });
    await showAgents();
    await visitor.shot('home-agents-mobile');
    await visitor.page.setViewport({ width: 1400, height: 1000 });
    await visitor.page.evaluate(() => window.scrollTo(0, 0));
    await visitor.page.waitForSelector('.v-app-bar a[href="/tarifs"]');
    await visitor.page.click('.v-app-bar a[href="/tarifs"]');
    await visitor.expect('Auto-hébergement');
    await visitor.expect('120,00');
    await visitor.page.waitForSelector('main table.comparison');
    await visitor.page.waitForFunction(() => [...document.querySelectorAll('table.comparison thead th')].slice(1).map(cell => cell.textContent).join() === 'Gratuit,Premium,Pro');
    await visitor.page.waitForFunction(() => [...document.querySelectorAll('table.comparison tbody tr')].some(row => row.cells[0].textContent === 'Lots ou biens inclus' && row.cells[2].textContent === '15'));
    await visitor.expect('Lots ou biens inclus');
    await visitor.fill('Lots de copropriété', '16');
    await visitor.expect('127,20');
    await visitor.page.click('[data-plan="pro"]');
    await visitor.expect('Essai de 14 jours');
    await visitor.fill('Lots de copropriété', '55');
    await visitor.expect('264,00');
    await visitor.shot('pricing');
    await visitor.page.browserContext().close();
    const session = await api()('POST', '/auth/login', { username: 'admin', password: 'admin' });
    const user = await openPage(JSON.stringify(session));
    const call = api(session.accessToken);
    const hoa = await call('POST', '/hoa', { name: 'Agence test', address, processing, profile: 'professional', siren: '732829320', activities: ['management', 'letting', 'sales'] });
    const base = '/hoa/' + hoa._id;
    const created = await call('POST', base + '/sci', { name: 'SCI du Parc', company: { regime: 'is', siren: '732829320', capital: 1000, manager: 'Camille Test', address }, exercise: { fromdate: YEAR + '-01-01' }, associates: [{ firstname: 'Camille', lastname: 'Test', email: 'manager@example.com', shares: 100 }] });
    const property = await call('POST', '/condominium/' + created._id + '/sci/property', { label: 'Appartement', type: 'dwelling' });
    await user.go(base + '/dashboard');
    await user.expect('Nouveau dossier bailleur');
    await user.expect('Nouveau dossier SCI');
    await user.go(base + '/create-owner');
    await user.expect('Nom du dossier bailleur');
    await user.expect('Adresse du bailleur');
    await user.go(base + '/dashboard');
    await user.press('Équipe');
    await user.press('Inviter un collaborateur');
    await user.fill('E-mail du collaborateur', 'commercial@example.org');
    await user.press('Créer l’invitation');
    await user.expect('Préparer l’e-mail');
    await user.shot('agency-team');
    user.page.once('dialog', dialog => dialog.accept());
    await user.press('Révoquer');
    await user.press('Espace commercial');
    await user.press('Contacts · 0');
    await user.press('Ajouter');
    await user.fill('Intitulé', 'Camille');
    await user.fill('email', 'camille@example.org');
    await user.press('Enregistrer');
    await user.expect('camille@example.org');
    await user.press('Suivi commercial');
    await user.press('Transmettre au réseau');
    await user.fill('Commentaire', 'Relecture du dossier');
    await user.page.click('.v-dialog form button[type=submit]');
    await user.expect('Relecture du dossier');
    await user.press('Fermer');
    const endpoint = base + '/office/agency';
    const contact = (await call('GET', endpoint)).rows[0]._id;
    const person = (await call('GET', base + '/office')).members.find(m => m.owner).id;
    await call('POST', endpoint, [{ kind: 'sale', data: { condo: created._id, contact, person, label: 'Vente du Parc', amount: 20000000, date: '2099-01-01' } }]);
    const sale = (await call('GET', endpoint)).rows.find(r => r.kind === 'sale');
    await call('POST', endpoint + '/trade', { action: 'contract', record: sale._id, version: sale.version || 0, number: 'V-100', property: property._id, mandateType: 'simple', date: '2020-01-01', end: '2021-01-01' });
    await call('POST', endpoint, [{ kind: 'mandate', data: { condo: created._id, property: property._id, contact, label: 'G-100', date: '2020-01-01', end: '2099-12-31', basisPoints: 700, vatRate: 2000 } }]);
    await user.page.reload({ waitUntil: 'networkidle0' });
    await user.press('Ventes à traiter · 1');
    await user.expect('Mandat expiré');
    await user.fill('Rechercher', 'V-100');
    await user.press('Suivi commercial');
    await user.expect('Le bien est exclu du flux de vente');
    await user.press('Fermer');
    await user.press('Gestion locative');
    await user.press('Mandats locatifs · 1');
    await user.page.click('.v-expansion-panel-title');
    await user.press('Encaissement');
    await user.fill('Référence bancaire unique', 'BANK-001');
    await user.fill('Montant (€)', '950');
    await user.fill('Dont charges (€)', '100');
    const setPeriod = (selector, value) => user.page.$eval(selector, (el, date) => {
      el.value = date;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
    await setPeriod('.v-dialog input[type=date]', '2024-01-15');
    await user.press('Enregistrer');
    await user.expect('890,50');
    await user.shot('agency-mandates');
    const mandate = (await call('GET', endpoint)).rows.find(r => r.kind === 'mandate')._id;
    await call('POST', endpoint, [{ kind: 'close', data: { mandate, month: '2024-01', sequence: 1, bank: 95000 } }]);
    await setPeriod('input[type=month]', '2024-01');
    await user.press('Préparer les honoraires');
    await user.expect('49,58');
    await user.press('Facturer');
    await user.expect('SIREN du client');
    await user.expect('Envoyer la facture');
    await user.shot('agency-fees');
    await user.press('Annuler');
    await user.press('Particulier · PDF');
    await user.expect('Émettre le PDF');
    const issued = await call('POST', endpoint + '/fees/2024-01/' + mandate, {
      individual: true, number: 'AG-TEST-1', name: 'Camille Test', duedate: day(7), address, fees: 5950
    });
    const file = await fetch(API + base + '/einvoices/' + issued.invoice + '/file', { headers: { Authorization: 'Bearer ' + session.accessToken } });
    if (issued.state !== 'issued' || !file.ok || !Buffer.from(await file.arrayBuffer()).subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      throw new Error('Missing local management invoice');
    }
    await call('POST', endpoint, [{ kind: 'listing', data: { condo: created._id, property: property._id, label: 'Appartement du Parc', rent: 95000 } }]);
    const listing = async () => (await call('GET', endpoint)).rows.find(r => r.kind === 'listing');
    await call('POST', endpoint, [{ kind: 'openSlot', data: { listing: (await listing())._id, person, date: day(7), time: '10:30' } }]);
    await call('PUT', '/modules/listingexport', { active: true });
    await call('PUT', '/modules/reso', { active: true });
    await call('PUT', '/modules/socialshare', { active: true });
    await user.page.reload({ waitUntil: 'networkidle0' });
    await user.press('Espace commercial');
    await user.press('Annonces · 1');
    await user.press('Ajouter une destination');
    await user.fill('Nom de la destination', 'Partenaire test');
    await user.press('Créer');
    await user.expect('Partenaire test');
    user.page.once('dialog', dialog => dialog.accept());
    await user.press('Suspendre');
    await user.expect('Reprendre');
    user.page.once('dialog', dialog => dialog.accept());
    await user.press('Reprendre');
    await user.shot('agency-distribution');
    await user.page.evaluate(() => [...document.querySelectorAll('summary')].find(el => el.innerText.includes('API RESO')).click());
    await user.press('Ajouter un partenaire');
    await user.fill('Partenaire', 'Site vitrine');
    await user.page.click('.v-dialog form button[type=submit]');
    await user.expect('Copiez le secret maintenant');
    await user.expect('Site vitrine');
    await user.page.evaluate(() => [...document.querySelectorAll('summary')].find(el => el.innerText.includes('API RESO')).click());
    await user.press('Diffusion');
    await user.fill('Texte public', 'Visites sur rendez-vous');
    await user.pick('Compte de publication', 'Partage manuel');
    await user.page.waitForFunction(() => [...document.querySelectorAll('.v-dialog textarea')].some(t => t.value.includes('Appartement du Parc') && t.value.includes('Visites sur rendez-vous')));
    await user.shot('agency-social');
    await user.press('Fermer');
    const guest = await openPage();
    await guest.go(new URL((await listing()).bookingUrl).pathname);
    await guest.expect('10:30');
    await guest.page.click('.v-radio input');
    await guest.fill('Nom', 'Visiteur Test');
    await guest.fill('Email', 'visit@example.org');
    await guest.shot('agency-booking');
    await guest.press('Réserver ce créneau');
    await guest.expect('Créneau réservé');
    await guest.page.browserContext().close();
    await user.press('Site vitrine');
    await user.fill('Adresse permanente', 'agence-du-parc');
    await user.fill('E-mail public', 'contact@example.org');
    await user.fill('Présentation', 'Découvrez notre sélection de logements à Strasbourg.');
    await user.page.click('input[name="site-enabled"]');
    await user.press('Enregistrer la vitrine');
    await user.expect('Annonces de la vitrine');
    await user.pick('Bien à présenter', 'Appartement du Parc');
    await user.fill('Titre public', 'Appartement avec terrasse');
    await user.fill('Ville', 'Strasbourg');
    await user.fill('Description publique', 'Au calme, à proximité du parc.');
    await user.press('Ajouter ou actualiser la fiche');
    await user.expect('Appartement avec terrasse');
    await call('PUT', '/modules/localcaptcha', { active: true });
    const publicPage = await openPage();
    await publicPage.page.goto(WEB + '/agence/agence-du-parc');
    await publicPage.expect('Appartement avec terrasse');
    await publicPage.shot('agency-site');
    await publicPage.page.setViewport({ width: 375, height: 812 });
    await Promise.all([publicPage.page.waitForNavigation(), publicPage.page.click('nav a[href="?service=vendre"]')]);
    await publicPage.expect('Demander une estimation');
    await publicPage.shot('agency-site-service');
    await Promise.all([publicPage.page.waitForNavigation(), publicPage.page.click('nav a[href="?type=rent"]')]);
    await publicPage.expect('Biens à louer');
    await Promise.all([publicPage.page.waitForNavigation(), publicPage.page.click('a[href^="?bien="]')]);
    await publicPage.expect('Au calme');
    await publicPage.shot('agency-site-mobile');
    await publicPage.page.type('#contact input[name=name]', 'Visiteur Test');
    await publicPage.page.type('#contact input[name=email]', 'visit@example.org');
    await publicPage.page.type('#contact textarea', 'Question sur la terrasse');
    const widget = await (await publicPage.page.waitForSelector('#contact iframe', { visible: true })).contentFrame();
    const key = await widget.$eval('#answer', input => input.dataset.key);
    const challenge = await db.collection('captchachallenges').findOne({ key });
    await widget.type('#answer', challenge.answer);
    await publicPage.page.click('#contact button');
    await publicPage.expect('Votre message a été transmis');
    await user.press('Boîte de réception');
    await user.expect('Question sur la terrasse');
    const messages = '/condominium/' + created._id + '/message';
    await call('POST', messages, { subject: 'Travaux du jardin', text: 'Le jardinier passe lundi.' });
    await user.press('Tous les biens');
    await user.expect('Messages collectifs');
    const openThread = async () => {
      await user.expect('Travaux du jardin');
      await user.page.evaluate(() => [...document.querySelectorAll('.v-list-item-title')].find(el => el.innerText.includes('Travaux du jardin')).click());
      await user.page.waitForSelector('.conversation textarea', { visible: true });
    };
    await openThread();
    await user.page.type('.conversation textarea', 'Les travaux sont confirmés.');
    await user.page.click('.conversation button[type=submit]');
    await user.page.waitForSelector('.conversation article:nth-of-type(2)');
    await user.shot('agency-thread');
    await user.go(messages);
    await openThread();
    await user.expect('Les travaux sont confirmés.');
    await user.page.setViewport({ width: 375, height: 812 });
    // Let the desktop navigation drawer finish closing before measuring mobile layout.
    await user.page.waitForFunction(() => !document.getAnimations().some(animation =>
      animation.playState === 'running' && animation.effect?.target?.closest('.v-navigation-drawer, .v-main')));
    await wait(400);
    await user.shot('messages-mobile');
    await user.page.setViewport({ width: 1400, height: 1000 });
    await publicPage.page.browserContext().close();
    await user.go('/admin/modules');
    await user.expect('HubSpot');
    const catalogue = async name => {
      await user.page.evaluate(() => {
        const cards = [...document.querySelectorAll('.module-entry')];
        const crm = cards.find(el => el.innerText.includes('HubSpot'));
        if (!crm?.querySelector('dl') || crm.querySelectorAll('dt').length !== 2) throw new Error('Missing CRM data summary');
        crm.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
      await user.shot(name);
      const overflow = await user.page.$$eval('.module-entry', cards => cards.filter(el => el.scrollWidth > el.clientWidth + 1)
        .map(el => el.innerText.split('\n')[0] + ' ' + el.scrollWidth + '/' + el.clientWidth));
      if (overflow.length) throw new Error('Module overflow: ' + overflow.join(', '));
    };
    await catalogue('catalogue');
    await user.page.setViewport({ width: 375, height: 812 });
    await user.page.reload({ waitUntil: 'networkidle0' });
    await user.expect('HubSpot');
    await catalogue('catalogue-mobile');
  } else if (only === 'tours') {
    const session = await api()('POST', '/auth/login', { username: 'admin', password: 'admin' });
    const user = await openPage(JSON.stringify(session));
    const { page } = user;
    for (const name of ['', 'Résidence des Lilas', 'SCI du Rhin', 'Locations de Chloé']) {
      const base = name ? '/condominium/' + (await db.collection('condominiums').findOne({ name }))._id : '/user';
      const route = base + '/dashboard';
      console.log('Tour', route);
      await user.go(route);
      await page.waitForSelector('dialog[open] .bubble');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('Escape');
      await page.reload({ waitUntil: 'networkidle0' });
      if (await page.$('dialog[open]')) throw new Error('Tour repeated');
      await page.setViewport({ width: 375, height: 720 });
      const replay = 'button[aria-label="Relancer la visite guidée"]';
      await page.waitForSelector(replay, { visible: true });
      await page.focus(replay);
      await page.keyboard.press('Enter');
      await wait(400);
      for (let i = 0; i < 12; i++) {
        await wait(300);
        await page.waitForSelector('dialog[open] .bubble');
        const label = await page.$eval('dialog[open]', el => {
          const box = el.querySelector('.bubble').getBoundingClientRect();
          const spot = el.querySelector('.spot').getBoundingClientRect();
          if (box.left < 0 || box.right > innerWidth || box.bottom > innerHeight || spot.right < 10 || spot.bottom < 0 || spot.top > innerHeight) throw new Error('Tour outside viewport');
          return el.querySelector('button:last-child').innerText.trim().toLowerCase();
        });
        console.log(i + 1, label);
        const expected = name.startsWith('Locations') ? 9 : name.startsWith('SCI') ? (await page.$('[data-tour="period"]') ? 12 : 11) : 10;
        if (label === 'terminer' && i + 1 !== expected) throw new Error('Missing tour steps');
        await page.click('dialog[open] button:last-child');
        await wait(150);
        if (label === 'terminer') break;
      }
      if (await page.$('dialog[open]')) throw new Error('Tour did not close');
      await page.setViewport({ width: 1400, height: 1000 });
      await wait(500);
      if (!name) {
        await page.click('[data-tour="spaces"] [role="tab"]:last-of-type');
        await page.waitForSelector('a[href*="tab=properties&property="]', { visible: true });
      } else if (name.startsWith('Locations') || name.startsWith('SCI')) {
        const tabs = '[data-tour="views"] [role="tab"]';
        await page.$eval(tabs, el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await page.click(tabs + ':first-of-type');
        await user.expect('Cash-flow');
        await page.click(tabs + ':last-of-type');
        await page.waitForSelector('[data-tour="balance"]');
        await page.reload({ waitUntil: 'networkidle0' });
        await page.waitForSelector('[data-tour="balance"]');
      }
    }
    const company = await db.collection('condominiums').findOne({ name: 'SCI du Rhin' });
    const root = '/condominium/' + company._id;
    const call = api(session.accessToken);
    const createBuilding = (label, names) => call('POST', root + '/sci/building', { label, address, lots: names.map(label => ({ label, type: 'dwelling' })) });
    const grouped = await createBuilding('Résidence test', ['Studio A', 'Studio B']);
    const single = await createBuilding('Annexe test', ['Studio seul']);
    await user.go('/user/dashboard');
    await page.click('[data-tour="spaces"] [role="tab"]:last-of-type');
    await user.expect('Studio seul');
    const path = root + '/building/' + grouped._id;
    if (await page.$('a[href="' + root + '/building/' + single._id + '"]')) throw new Error('Single unit grouped');
    await page.$eval('a[href="' + path + '"]', link => link.closest('.v-card').querySelector('.v-expansion-panel-title').click());
    await user.expect('Studio A');
    await user.expect('Studio B');
    await page.click('a[href="' + path + '"]');
    await user.expect('Studio A');
    await user.go(path + '?tab=performance');
    await user.expect('Cash-flow');
    for (const tab of ['documents', 'loans', 'keys']) await user.go(path + '?tab=' + tab);
    const flats = [];
    for (const area of [60, 40, 20]) {
      flats.push(await call('POST', root + '/sci/property', { label: 'Appartement ' + area, type: 'dwelling', area, address: { ...address, street: area + ' rue du Test' } }));
    }
    await user.go(root + '/details?tab=properties');
    await user.press('Ajouter un immeuble');
    await user.press('Ajouter un bien existant');
    await page.$eval('.v-dialog .mdi-delete', icon => icon.closest('button').click());
    await wait(300);
    await user.fill('Libellé', 'Immeuble regroupé');
    const selectFlat = async area => {
      await user.pick('Biens existants', 'Appartement ' + area);
      await page.keyboard.press('Escape');
      await wait(300);
    };
    await selectFlat(60);
    await selectFlat(40);
    await user.expect('60 rue du Test');
    await user.press('Enregistrer');
    await user.expect('Immeuble regroupé');
    const created = (await call('GET', root + '/sci/buildings')).find(b => b.label === 'Immeuble regroupé');
    if (created.address.street !== '60 rue du Test') throw new Error('Wrong address copied');
    await user.go(root + '/building/' + created._id);
    await user.press('Rattacher un bien existant');
    await selectFlat(20);
    await user.press('Enregistrer');
    await user.expect('Appartement 20');
    const attached = (await call('GET', root + '/sci/properties')).filter(p => p.building === created._id);
    if (attached.some(p => p.address.street !== p.area + ' rue du Test')) throw new Error('Property address changed');
    await user.go('/hoa/' + company.hoa + '/dashboard');
    await page.click('[data-tour="spaces"] [role="tab"]:last-of-type');
    await page.waitForSelector('a[href="' + path + '"]', { visible: true });
    await page.waitForSelector('a[href*="/estateset/"], a[href*="/estate/"]', { visible: true });
    await page.click('[data-tour="spaces"] [role="tab"]:first-of-type');
    await page.waitForSelector('a[href="' + root + '"]', { visible: true });
    if (attached.length !== 3 || !flats.every(flat => attached.some(p => p._id === flat._id && p.share === flat.area * 10))) throw new Error('Incorrect building shares or properties');
  } else if (only === 'guides') {
    await captureGuides();
  } else if (only === 'demo-data') {
    await exportExamples();
  } else if (only === 'captures') {
    await captureExamples();
  } else {
    await runScenarios(terms, processing);
  }
  await mongo.close();
} catch (error) {
  problems.push(error.stack);
} finally {
  await browser?.close();
  for (const child of processes.reverse()) {
    if (child.exitCode === null) {
      child.kill();
      await Promise.race([ended(child), wait(5000)]);
    }
  }
}
if (problems.length > 0) {
  console.error([...new Set(problems)].join('\n'));
  console.error('The logs are in ' + data);
  process.exit(1);
}
rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
console.log(only ? 'This part works in the browser.' : 'Everything works in the browser.');
process.exit();

async function runScenarios(terms, processing) {
  const user = await openPage();
  let secret;
  let call;

  await step('registration and sign-in', async () => {
    await api()('POST', '/auth/register', { username: 'manager', password: PASSWORD, contact: { firstname: 'Camille', lastname: 'Test', email: 'manager@example.com' }, language: 'fr', terms });
    await db.collection('users').updateOne({ username: 'manager' }, { $set: { state: 'active' }, $addToSet: { roles: 'ROLE_ADMIN' } });
    await user.go('/login');
    await user.fill("Nom d'utilisateur", 'manager');
    await user.fill('Mot de passe', PASSWORD);
    await user.press('Authentification');
    if (!user.page.url().endsWith('/user/dashboard')) {
      throw new Error('Not signed in: ' + await user.text());
    }
    const { accessToken } = await user.page.evaluate(() => JSON.parse(localStorage.getItem('user')));
    call = api(accessToken);
  });

  await step('two-step sign-in', async () => {
    await user.go('/user/security');
    await user.press('Avec une application');
    await user.fill('Mot de passe actuel', PASSWORD);
    await user.press('Enregistrer');
    secret = await user.page.$eval('code', (element) => element.innerText.trim());
    await user.shot('twofactor');
    await user.fill('Code', getCode(secret, getCounter()));
    await user.press('Activer');
    await user.expect('codes de secours');
    await user.press('Je les ai conservés');
    const other = await openPage();
    await other.go('/login');
    await other.fill("Nom d'utilisateur", 'manager');
    await other.fill('Mot de passe', PASSWORD);
    await other.press('Authentification');
    // A code is only used once: the next one is accepted early
    await other.fill('Code', getCode(secret, getCounter() + 1));
    await other.press('Authentification');
    if (!other.page.url().endsWith('/user/dashboard')) {
      throw new Error('The code is refused: ' + await other.text());
    }
    // The first session has to sign in again
    await db.collection('users').updateOne({ username: 'manager' }, { $set: { 'twofactor.counter': 0 } });
    const session = await other.page.evaluate(() => localStorage.getItem('user'));
    await user.page.evaluate((value) => localStorage.setItem('user', value), session);
    await user.page.reload({ waitUntil: 'networkidle0' });
    call = api(JSON.parse(session).accessToken);
    await other.page.close();
  });

  await step('code by email, passkey and end of a session', async () => {
    await api()('POST', '/auth/register', { username: 'modern', password: PASSWORD, contact: { firstname: 'Sacha', lastname: 'Test', email: 'modern@example.com' }, language: 'fr', terms });
    await db.collection('users').updateOne({ username: 'modern' }, { $set: { state: 'active' } });
    const modern = await openPage();
    const device = await modern.page.createCDPSession();
    await device.send('WebAuthn.enable');
    await device.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    let used = 0;
    const getEmailCode = async () => {
      for (const end = Date.now() + 10000; Date.now() < end; await wait(100)) {
        const codes = emails.filter((text) => text.includes('modern@example.com')).map((text) => text.match(/>\s*(\d{6})\s*</)?.[1]).filter(Boolean);
        if (codes.length > used) {
          used = codes.length;
          return codes.at(-1);
        }
      }
      throw new Error('No code was sent by email');
    };
    const signIn = async () => {
      await modern.fill("Nom d'utilisateur", 'modern');
      await modern.fill('Mot de passe', PASSWORD);
      await modern.press('Authentification');
    };
    const signOut = async () => {
      await modern.page.evaluate(() => localStorage.removeItem('user'));
      await modern.page.goto(WEB + '/login', { waitUntil: 'networkidle0' });
    };
    await modern.go('/login');
    await modern.shot('login');
    await signIn();
    await modern.go('/user/security');
    await modern.press('Par e-mail');
    await modern.fill('Mot de passe actuel', PASSWORD);
    await modern.press('Enregistrer');
    await modern.fill('Code', await getEmailCode());
    await modern.press('Activer');
    await modern.press('Je les ai conservés');
    await signOut();
    await signIn();
    await modern.expect('envoyé par e-mail');
    await modern.shot('login-email-code');
    await modern.fill('Code', await getEmailCode());
    await modern.press('Authentification');
    await modern.go('/user/security');
    await modern.press("Ajouter une clé d'accès");
    await modern.fill('Nom', 'Mon téléphone');
    await modern.fill('Mot de passe actuel', PASSWORD);
    await modern.fill('Code', await getEmailCode());
    await modern.shot('passkey-add');
    await modern.press('Enregistrer');
    await modern.expect('Mon téléphone');
    await modern.press('Supprimer mon mot de passe');
    await modern.shot('passkey-password');
    await modern.press('Enregistrer');
    await modern.expect("n'a pas de mot de passe");
    await modern.shot('security');
    await signOut();
    await modern.press("Se connecter avec une clé d'accès");
    if (!modern.page.url().endsWith('/user/dashboard')) {
      throw new Error('The passkey is refused: ' + await modern.text());
    }
    // Closed from another device: the same page comes back after the sign-in. The refusals of the server are expected here
    await modern.go('/user/security');
    const known = problems.length;
    await db.collection('users').updateOne({ username: 'modern' }, { $inc: { sessionversion: 1 } });
    await modern.press('Déconnecter les autres appareils');
    await modern.expect('Votre session est terminée');
    problems.splice(known);
    await modern.press("Se connecter avec une clé d'accès");
    await modern.expect('Mon téléphone');
    // Both dashboard lists can fail together. Only the sign-in prompt should remain.
    const beforeDashboard = problems.length;
    await db.collection('users').updateOne({ username: 'modern' }, { $inc: { sessionversion: 1 } });
    await modern.go('/user/dashboard');
    await modern.expect('Votre session est terminée');
    if (await modern.page.$('.v-snackbar--active') || new URL(modern.page.url()).searchParams.get('redirect') !== '/user/dashboard') {
      throw new Error('Unexpected error or missing redirect after the dashboard session ended');
    }
    const failures = problems.splice(beforeDashboard);
    problems.push(...failures.filter(message => !/HTTP 401 \S+\/(condominium\/list|hoa\/list\?options=true)$/.test(message)));
    await modern.page.browserContext().close();
  });

  if (only === 'auth') return;

  await step('slow page', async () => {
    const isShown = (selector) => user.page.evaluate((selector) => !!document.querySelector(selector), selector);
    const open = (url) => user.page.evaluate((url) => { document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(url); }, url);
    await user.go('/user/dashboard');
    if (await isShown('.app-loading') || await isShown('.page-loading > *')) {
      throw new Error('The page is ready, and still shown as loading');
    }
    // Nothing is answered until it is shown: the result does not depend on the speed of the computer
    const held = [];
    let holding = true;
    const hold = (request) => (holding ? held.push(request) : request.continue());
    await user.page.setRequestInterception(true);
    user.page.on('request', hold);
    try {
      await open('/user/security');
      for (const end = Date.now() + 8000; !await isShown('.page-loading > *'); await wait(50)) {
        if (Date.now() > end) {
          throw new Error('The page is not shown as loading, with ' + held.length + ' requests without answer');
        }
      }
      await user.shot('loading');
    } finally {
      holding = false;
      await Promise.all(held.map((request) => request.continue()));
      user.page.off('request', hold);
      await user.page.setRequestInterception(false);
    }
    await user.page.waitForFunction(() => !document.querySelector('.page-loading > *') && !document.querySelector('.app-loading'), { timeout: 10000 });
  });

  await step('modules', async () => {
    await user.go('/admin/modules');
    await user.expect('Mollie');
    const pressIn = (name, selector) => user.page.evaluate((name, selector) => [...document.querySelectorAll('.v-list-item')].find((item) => item.innerText.trim().startsWith(name)).querySelector(selector).click(), name, selector);
    // Without its key, the switch opens the form
    await pressIn('Google Street View', 'input[type=checkbox]');
    await user.expect('Google facture chaque affichage');
    await user.shot('module-form');
    await user.press('Annuler');
    await pressIn('Google Drive', '.v-btn');
    await user.expect(WEB + '/drive/callback');
    await user.shot('module-googledrive');
    await user.press('Annuler');
    // The server of the emails is known: its settings are tried, then saved
    await pressIn('SMTP', '.v-btn');
    await user.fill("Adresse de l'expéditeur", 'contact@example.com');
    await user.fill('Mot de passe actuel', PASSWORD);
    await db.collection('users').updateOne({ username: 'manager' }, { $set: { 'twofactor.counter': 0 } });
    await user.fill('Code', getCode(secret, getCounter()));
    await user.shot('module-smtp');
    await user.press('Enregistrer');
    await user.expect('Revenir aux réglages du serveur');
    await user.shot('modules');
    await db.collection('users').updateOne({ username: 'manager' }, { $set: { 'twofactor.counter': 0 } });
    await pressIn('Nextcloud', '.v-btn');
    await user.expect('Autoriser les adresses du réseau local');
    await user.page.$$eval('.v-dialog .v-checkbox', (list) => list.at(-1).querySelector('input').click());
    await user.fill('Mot de passe actuel', PASSWORD);
    await user.fill('Code', getCode(secret, getCounter()));
    await user.press('Enregistrer');
    await user.expect('Revenir aux réglages du serveur');
    await db.collection('users').updateOne({ username: 'manager' }, { $set: { 'twofactor.counter': 0 } });
    await user.go('/privacy');
    await user.expect('Services extérieurs de ce site');
    await user.shot('privacy');
  });

  await step('copies on a drive', async () => {
    const files = [];
    const drive = createServer((req, res) => {
      if (req.method === 'PUT') {
        files.push(decodeURIComponent(req.url));
      }
      req.resume().on('end', () => res.writeHead({ PROPFIND: 207, MKCOL: 201 }[req.method] || 201).end());
    });
    await new Promise((resolve) => drive.listen(0, '127.0.0.1', resolve));
    try {
      await user.go('/user/drive');
      await user.press('Connecter');
      await user.fill('Adresse', 'http://127.0.0.1:' + drive.address().port);
      await user.fill('Identifiant', 'camille');
      await user.fill("Mot de passe d'application", 'secret');
      await user.shot('drive-form');
      await user.press('Enregistrer');
      await user.expect('document(s) copié(s)');
      await user.press('Copier maintenant');
      await user.expect('Dernière copie');
      await user.shot('drive');
    } finally {
      await new Promise((resolve) => drive.close(resolve));
    }
  });

  /** As an administrator saved them. */
  const encryptSettings = (values) => {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', Buffer.from(hkdfSync('sha256', env.SECRETS_KEY || env.TOKEN_SECRET, '', 'syncoop-secrets', 32)), iv);
    const content = Buffer.concat([cipher.update(JSON.stringify(values)), cipher.final()]);
    return [iv, cipher.getAuthTag(), content].map((part) => part.toString('base64')).join('.');
  };

  await step('dates in an own calendar', async () => {
    const { startCalendar } = await import('../test/caldav.js');
    const calendar = await startCalendar('secret');
    await db.collection('modules').updateOne({ _id: 'caldav' }, { $set: { on: true, values: encryptSettings({ local: true }) } }, { upsert: true });
    try {
      await user.go('/user/calendar');
      await user.press('Créer le mot de passe');
      await user.expect('il ne sera plus affiché');
      await user.shot('calendar-server');
      await user.press('Connecter');
      await user.fill('Adresse', calendar.url);
      await user.fill('Identifiant', 'jane');
      await user.fill("Mot de passe d'application", 'secret');
      await user.shot('calendar-form');
      await user.press('Enregistrer');
      await user.press('Synchroniser maintenant');
      await user.expect('Dernière synchronisation');
      await user.shot('calendar-sync');
    } finally {
      await calendar.stop();
    }
  });

  await step('access to Google Drive', async () => {
    // Nothing of this test goes to Google
    await db.collection('modules').updateOne({ _id: 'googledrive' }, { $set: { on: true, values: encryptSettings({ client: 'app', secret: 'secret' }) } }, { upsert: true });
    await user.go('/user/dashboard');
    await user.go('/user/drive');
    await user.expect('une société américaine');
    await user.page.evaluate(() => [...document.querySelectorAll('.v-card')].find((item) => item.innerText.startsWith('Google Drive')).querySelector('.v-card-actions .v-btn').click());
    await user.expect('Continuer vers Google Drive');
    await user.shot('drive-access');
    let asked;
    const refuse = (request) => {
      const url = new URL(request.url());
      if (url.hostname !== 'accounts.google.com') {
        return request.continue();
      }
      asked = url.searchParams;
      const back = asked.get('redirect_uri') + '?' + new URLSearchParams({ error: 'access_denied', state: asked.get('state') });
      return request.respond({ status: 200, contentType: 'text/html', body: '<script>location.replace(' + JSON.stringify(back) + ')</script>' });
    };
    await user.page.setRequestInterception(true);
    user.page.on('request', refuse);
    try {
      await user.press('Continuer vers Google Drive');
      await user.expect("l'accès n'a pas été donné");
    } finally {
      user.page.off('request', refuse);
      await user.page.setRequestInterception(false);
    }
    if (asked.get('scope') !== 'https://www.googleapis.com/auth/drive.file') {
      throw new Error('The access which is asked is not the expected one');
    }
    await user.shot('drive-refused');
    await user.press('Retour aux drives');
    await user.expect('Copier maintenant');
    await db.collection('modules').deleteOne({ _id: 'googledrive' });
  });

  await step('connection of an assistant', async () => {
    // What an application on the computer of the user does
    let received;
    const callback = createServer((request, response) => {
      if (request.url.startsWith('/callback')) {
        received = new URL(request.url, 'http://127.0.0.1').searchParams;
      }
      response.end('<main>Connecté</main>');
    });
    await new Promise((resolve) => callback.listen(0, '127.0.0.1', resolve));
    const redirect = 'http://127.0.0.1:' + callback.address().port + '/callback';
    const send = async (path, body, headers = {}) => {
      const response = await fetch(WEB + path, { method: 'POST', headers, body });
      // The answers of the previous protocol are events
      const text = (await response.text()).replace(/^event: message\s+data: /, '');
      return { status: response.status, headers: response.headers, data: JSON.parse(text) };
    };
    const json = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
    const { status, headers } = await send('/mcp', '{}', json);
    const [, resource] = headers.get('www-authenticate').match(/resource_metadata="([^"]+)"/);
    const { authorization_servers: [issuer] } = await (await fetch(resource)).json();
    const server = await (await fetch(new URL('/.well-known/oauth-authorization-server', issuer))).json();
    const { data: { client_id: client } } = await send('/oauth/register', JSON.stringify({ client_name: 'Assistant de test', redirect_uris: [redirect] }), json);
    const verifier = randomBytes(32).toString('base64url');
    const query = new URLSearchParams({ client_id: client, redirect_uri: redirect, response_type: 'code', state: 'abc', scope: 'read', resource: WEB + '/mcp', code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' });
    const { pathname } = new URL(server.authorization_endpoint);

    const visitor = await openPage();
    await visitor.go(pathname + '?' + query);
    await visitor.fill("Nom d'utilisateur", 'manager');
    await visitor.fill('Mot de passe', PASSWORD);
    await visitor.press('Authentification');
    await visitor.fill('Code', getCode(secret, getCounter()));
    await visitor.press('Authentification');
    await visitor.expect('Assistant de test');
    await visitor.shot('assistant-authorize');
    await visitor.press('Autoriser');
    for (const end = Date.now() + 8000; !received && Date.now() < end;) {
      await wait(100);
    }
    await visitor.page.close();
    callback.close();
    const { data: tokens } = await send('/oauth/token', new URLSearchParams({ grant_type: 'authorization_code', code: received.get('code'), client_id: client, redirect_uri: redirect, code_verifier: verifier, resource: WEB + '/mcp' }));
    const { data: answer } = await send('/mcp', JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_entities', arguments: {} } }), { ...json, Authorization: 'Bearer ' + tokens.access_token });
    if (status !== 401 || received.get('state') !== 'abc' || received.get('iss') !== server.issuer || answer.result?.content[0].text !== '[]') {
      throw new Error('The assistant is not connected: ' + JSON.stringify([status, tokens, answer]));
    }
    await user.go('/user/dashboard');
    await user.go('/user/security');
    await user.expect('Assistant de test');
    await user.shot('assistant-list');
    await user.go('/admin/modules');
    await user.expect('Assistants connectés');
    await user.expect('Assistant de test');
    await user.page.evaluate(() => [...document.querySelectorAll('.v-card-title')].find((item) => item.innerText.includes('Assistants connectés')).scrollIntoView());
    await user.shot('assistant-all');
    await user.go('/user/security');
    await user.press('Déconnecter');
    await user.expect("Aucun assistant n'est connecté");
  });

  const hoa = await call('POST', '/hoa', { name: 'Syndicat des Lilas', address, processing });
  await step('role of a manager', async () => {
    await call('POST', '/hoa/' + hoa._id + '/manager', { email: 'modern@example.com' });
    await user.go('/hoa/' + hoa._id + '/settings');
    await user.expect('modern@example.com');
    await user.page.click('.v-list-item .v-select');
    await wait(500);
    await user.page.evaluate(() => [...document.querySelectorAll('.v-overlay .v-list-item')].find((item) => item.innerText.includes('Comptable')).click());
    await user.expect('Comptable (lecture seule)');
    await user.shot('managers');
    const { accountants, users } = await db.collection('hoas').findOne({ _id: new ObjectId(hoa._id) });
    if (accountants?.length !== 1 || users.length > 0) {
      throw new Error('The role did not change');
    }
    await call('DELETE', '/hoa/' + hoa._id + '/manager/' + accountants[0]);
  });
  await step('look of an organisation', async () => {
    await user.go('/hoa/' + hoa._id + '/settings');
    await user.press('Propriétés');
    await user.expect('Apparence');
    await user.page.evaluate(() => {
      document.querySelector('[aria-label="Vert"]').click();
      document.querySelector('[aria-label="Icône 2"]').click();
    });
    await user.shot('look');
    await user.page.evaluate(() => [...document.querySelectorAll('.v-card')].filter((card) => card.innerText.startsWith('Apparence')).pop().querySelector('.v-card-actions .v-btn').click());
    await user.expect('Icône');
    await wait(500);
    if ((await db.collection('hoas').findOne({ _id: new ObjectId(hoa._id) })).look?.colour !== 'green') {
      throw new Error('The look is not saved');
    }
    await user.page.click('.v-app-bar nav a[href="/hoa/' + hoa._id + '/dashboard"]');
    await user.page.waitForFunction(() => document.querySelector('main h3')?.innerText === 'Syndicat des Lilas');
    await user.page.click('.v-navigation-drawer a[href="/user/dashboard"]');
    await user.page.waitForSelector('a.link-card-icon[href="/hoa/' + hoa._id + '/dashboard"]');
    await user.shot('dashboard-look');
  });

  // A condominium and an SCI at the same time, as two people would do
  const session = await user.page.evaluate(() => localStorage.getItem('user'));
  const [other, third] = [await openPage(session), await openPage(session)];
  const parts = { ...(only === 'review' && { review: () => useCondominium(user, call, hoa) }), ...(only === 'office' && { office: () => useOffice(user, call, hoa) }), condominium: () => useCondominium(user, call, hoa), company: () => useCompany(other, call, hoa), owner: () => useOwner(third, call), example: useExample };
  if (only && !parts[only]) {
    throw new Error('Unknown part: ' + only);
  }
  await Promise.all((only ? [parts[only]] : Object.values(parts)).map((part) => part()));
}
