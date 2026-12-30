import express from 'express';
import { preview } from '../../client/node_modules/vite/dist/node/index.js';
import demoRoutes from '../routes/demo.js';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import path from 'node:path';

const app = express();
demoRoutes(app, true);
const api = await new Promise(resolve => {
  const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
});
const target = 'http://127.0.0.1:' + api.address().port;
const site = await preview({
  root: path.resolve(import.meta.dirname, '../../client'),
  preview: { host: '127.0.0.1', port: 0, proxy: { '/api': { target, rewrite: p => p.slice(4) } } }
});
const root = 'http://127.0.0.1:' + site.httpServer.address().port;
let browser;
try {
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {
    const url = new URL(r.url());
    if (url.pathname.startsWith('/api/') && (!url.pathname.startsWith('/api/demo/') || r.headers().authorization)) errors.push(r.url());
  });
  page.on('console', m => { if (m.type() === 'error') console.log(m.text().slice(0,150)); });
  await page.evaluateOnNewDocument(() => localStorage.setItem('user', '{"accessToken":"sentinel","_id":"prod"}'));
  for (const profile of ['copropriete', 'sci', 'location']) {
    const url = target + '/demo/' + profile;
    for (const method of ['POST', 'DELETE', 'PUT']) assert.equal((await fetch(url, { method })).status, 404);
    const { id, pages, data } = await (await fetch(url)).json();
    assert.ok(Object.keys(data).every(key => key.startsWith('/condominium/' + id + '/')));
    await page.goto(root + '/demo/' + profile);
    await new Promise(resolve => setTimeout(resolve, 900));
    console.log(profile, pages.length, 'example views');
    await page.waitForSelector('.demo-banner', { timeout: 3000 });
    for (const view of pages) {
      await page.evaluate(route => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(route).then(() => null), '/condominium/' + id + '/' + view);
      await new Promise(resolve => setTimeout(resolve, 450));
      if (profile === 'copropriete' && view === 'dashboard') {
        await page.waitForFunction(() => document.body.innerText.includes('Lots en retard'), { timeout: 3000 });
      }
      const issue = await page.evaluate(() => {
        const ui = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.ui;
        const text = ui.error.show ? ui.error.message : '';
        ui.error.show = false;
        return text;
      });
      if (issue) errors.push(profile + ' ' + view + ' ' + issue);
    }
    const refused = await page.evaluate(async () => {
      const router = document.querySelector('#app').__vue_app__.config.globalProperties.$router;
      const before = router.currentRoute.value.path;
      await router.push('/condominium/aaaaaaaaaaaaaaaaaaaaaaaa/dashboard');
      return before === router.currentRoute.value.path;
    });
    assert.ok(refused);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('user')).accessToken), 'sentinel');
  }
  assert.equal((await fetch(target + '/demo/admin')).status, 404);
  assert.equal((await fetch(target + '/demo/sci/document')).status, 404);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await site.close();
  api.close();
}
