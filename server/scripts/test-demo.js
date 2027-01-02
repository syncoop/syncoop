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
  const agent = process.argv.includes('--agent-screens');
  const capture = agent || process.argv.includes('--agency-screens');
  if (capture) await page.setViewport({ width: 1440, height: 970 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {
    const url = new URL(r.url());
    if (url.pathname.startsWith('/api/') && (!url.pathname.startsWith('/api/demo/') || r.headers().authorization)) errors.push(r.url());
  });
  page.on('console', m => { if (m.type() === 'error') console.log(m.text().slice(0,150)); });
  await page.evaluateOnNewDocument(() => localStorage.setItem('user', '{"accessToken":"sentinel","_id":"prod"}'));
  for (const profile of ['copropriete', 'sci', 'location', 'mandataire', 'agence']) {
    if (capture && profile !== (agent ? 'mandataire' : 'agence')) continue;
    const url = target + '/demo/' + profile;
    for (const method of ['POST', 'DELETE', 'PUT']) assert.equal((await fetch(url, { method })).status, 404);
    const { id, pages, data } = await (await fetch(url)).json();
    assert.ok(Object.keys(data).every(key => key.startsWith('/condominium/' + id + '/')));
    await page.goto(root + '/demo/' + profile);
    await new Promise(resolve => setTimeout(resolve, 900));
    console.log(profile, pages.length, 'example views');
    await page.waitForSelector('.demo-banner', { timeout: 3000 });
    assert.equal(await page.$eval('.demo-banner select', select => select.value), profile);
    if (['agence', 'mandataire'].includes(profile)) {
      const choose = async label => {
        await page.waitForFunction(label => [...document.querySelectorAll('button')].some(b => b.textContent.trim() === label), {}, label);
        await page.evaluate(label => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === label).click(), label);
      };
      const example = async (label, text, view) => {
        await choose(label);
        await page.waitForFunction(text => document.body.innerText.includes(text), {}, text);
        if (capture && view) {
          await new Promise(resolve => setTimeout(resolve, 600));
          await page.screenshot({ path: path.resolve(import.meta.dirname, '../../client/public/visuels/fr/' + profile + '-' + view + '.webp'), quality: 90 });
        }
      };
      await example('Recherche acquéreur', 'Achat à Strasbourg');
      await example('Vente et offre', 'Trois pièces avec balcon');
      await choose('Suivi commercial');
      await page.waitForSelector('.v-dialog .v-card', { visible: true });
      await page.waitForFunction(() => document.querySelector('.v-dialog')?.innerText.includes('268'));
      if (capture) {
        await new Promise(resolve => setTimeout(resolve, 600));
        await page.screenshot({ path: path.resolve(import.meta.dirname, '../../client/public/visuels/fr/' + profile + '-sale.webp'), quality: 90 });
      }
      await page.keyboard.press('Escape');
      await page.waitForSelector('.v-dialog', { hidden: true });
      if (profile === 'agence') await example('Boîte de réception', 'Peut-on revoir le bien', 'inbox');
      await choose(profile === 'agence' ? 'Gestion locative' : 'Mise en location');
    }
    if (profile === 'mandataire') {
      await page.waitForFunction(() => document.body.innerText.includes('Maison avec jardin'), { timeout: 5000 });
      const panel = await page.$('.v-card:has(.v-tabs)');
      assert.ok(panel);
      assert.ok(await page.evaluate(() => !/Reversement|Baux et loyers|Opérations bancaires|Investisseur/.test(document.body.innerText)));
      if (capture) {
        for (const [tab, view] of [['Annonces', 'dashboard'], ['Candidatures', 'applications'], ['Messagerie', 'messages']]) {
          if (view !== 'dashboard') await panel.evaluate((el, label) => [...el.querySelectorAll('.v-tab')].find(t => t.textContent.trim().startsWith(label)).click(), tab);
          await page.evaluate(() => document.fonts.ready.then(() => true));
          await new Promise(resolve => setTimeout(resolve, 600));
          await (view === 'dashboard' ? page : panel).screenshot({ path: path.resolve(import.meta.dirname, '../../client/public/visuels/fr/mandataire-' + view + '.webp'), quality: 90 });
        }
        continue;
      }
    }
    if (profile === 'agence') {
      await page.waitForSelector('.v-expansion-panel-title');
      await page.click('.v-expansion-panel-title');
      await page.waitForFunction(() => document.body.innerText.includes('Plomberie') && document.body.innerText.includes('770,50'), { timeout: 5000 });
      if (capture) {
        const panel = await page.$('.v-card:has(.v-expansion-panel-title)');
        const save = async (target, view) => {
          await page.evaluate(() => document.fonts.ready.then(() => true));
          await new Promise(resolve => setTimeout(resolve, 600));
          await target.screenshot({ path: path.resolve(import.meta.dirname, '../../client/public/visuels/fr/agence-' + view + '.webp'), quality: 90 });
        };
        await save(panel, 'mandate');
        for (const [tab, view] of [['Candidatures', 'applications'], ['Messagerie', 'messages'], ['Agenda', 'dashboard']]) {
          await panel.evaluate((el, label) => [...el.querySelectorAll('.v-tab')].find(t => t.textContent.trim().startsWith(label)).click(), tab);
          await save(view === 'dashboard' ? page : panel, view);
        }
        continue;
      }
    }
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
