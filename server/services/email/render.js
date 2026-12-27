import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pug from 'pug';
import { getTexts } from '../texts.js';

const DIRECTORY = path.join(import.meta.dirname, '../../emails');
const ENTITIES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': '\'', '&nbsp;': ' ', '&amp;': '&' };

/** For the clients which only show text. It only knows what our own templates contain. */
export function toText(html) {
  return html.replace(/<head>[\s\S]*?<\/head>|<!DOCTYPE[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .replace(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g, (all, link, label) => (label.includes('<img') ? '' : label + ' [' + link + ']'))
    .replace(/<br\/?>/g, '\n')
    .replace(/<\/(p|h1|tr)>/g, '\n\n')
    .replace(/<\/td>/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:lt|gt|quot|#39|nbsp|amp);/g, (entity) => ENTITIES[entity])
    .split('\n').map((line) => line.trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n').trim();
}

/** The subject and the content of an email, from its folder in `emails`. */
export function render(model, locals) {
  const texts = getTexts({ language: locals.locale });
  const read = (name) => pug.renderFile(path.join(DIRECTORY, model, name + '.pug'), { ...locals, t: (key) => texts[key] ?? key, cache: true });
  const html = read('html');
  return { subject: read('subject').replace(/\s+/g, ' ').trim(), html, text: toText(html) };
}

/** Without SMTP server, a developer sees the email in the browser. */
export async function preview({ to, subject, html, attachments = [] }) {
  const content = attachments.filter(({ cid }) => cid).reduce((page, { cid, path: file }) => page.replaceAll('cid:' + cid, 'data:image/png;base64,' + readFileSync(file).toString('base64')), html);
  const file = path.join(await mkdtemp(path.join(tmpdir(), 'syncoop-email-')), 'email.html');
  await writeFile(file, content.replace(/<body[^>]*>/, (body) => body + pug.render('p= text', { text: to + ' - ' + subject })));
  // The path is ours: nothing of the email is in the command
  const [command, ...options] = { win32: ['explorer.exe'], darwin: ['open'] }[process.platform] || ['xdg-open'];
  spawn(command, [...options, pathToFileURL(file).href], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}
