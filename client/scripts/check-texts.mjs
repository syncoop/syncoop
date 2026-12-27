/** Check that every text used by the application exists, in every language. */
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { createServer } from 'vite'

const root = path.resolve(import.meta.dirname, '../src')
const flatten = (texts, prefix = '', result = {}) => {
  for (const [key, value] of Object.entries(texts)) {
    typeof value === 'object' ? flatten(value, prefix + key + '.', result) : result[prefix + key] = value
  }
  return result
}
const walk = directory => fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(directory, entry.name)) : [path.join(directory, entry.name)])

const vite = await createServer({ root: path.dirname(root), server: { middlewareMode: true, watch: null }, appType: 'custom', logLevel: 'error' })
const { default: i18n, duplicates } = await vite.ssrLoadModule('/src/plugins/i18n.js')
const [en, fr] = ['en', 'fr'].map(language => flatten(i18n.global.messages.value[language]))
await vite.close()

const problems = [...duplicates.map(key => key + ' is given twice'), ...Object.keys(en).filter(key => !(key in fr)).map(key => key + ' has no French text'), ...Object.keys(fr).filter(key => !(key in en)).map(key => key + ' has no English text')]
const getParams = text => [...String(text).matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort().join()
problems.push(...Object.keys(en).filter(key => key in fr && getParams(en[key]) !== getParams(fr[key])).map(key => key + ' does not have the same values in both languages'))
for (const file of walk(root).filter(name => /\.(vue|js)$/.test(name) && !name.includes('plugins'))) {
  const source = fs.readFileSync(file, 'utf8')
  const name = path.relative(root, file)
  for (const [, , key, next] of source.matchAll(/\bt\(\s*(['"`])([\w.]+)\1\s*([,)+?])/g)) {
    const known = next === '+' ? Object.keys(en).some(other => other.startsWith(key)) : key in en
    if (!known) {
      problems.push(key + ' is used by ' + name + ' and does not exist')
    }
  }
  for (const [, key] of source.matchAll(/(?:title|breadCrumb|label)\s*:\s*'([a-z]\w*(?:\.\w+)+)'/g)) {
    if (!(key in en)) {
      problems.push(key + ' is used by ' + name + ' and does not exist')
    }
  }
}
// The errors that the server names
const server = path.resolve(root, '../../server')
for (const file of ['services', 'routes'].flatMap(name => walk(path.join(server, name))).filter(name => name.endsWith('.js'))) {
  for (const [, code] of fs.readFileSync(file, 'utf8').matchAll(/RuleError\((?:[^'()]*\? )?'([a-z]+_?[a-z_]*[a-z])'/g)) {
    if (!('error.codes.' + code in en) && !(code in { estate_shares_missing: 1 })) {
      problems.push('error.codes.' + code + ' is sent by ' + path.basename(file) + ' and does not exist')
    }
  }
}
// The notifications are sent by email with the texts of the server, and shown here with our own ones
for (const key of Object.keys(JSON.parse(fs.readFileSync(path.join(server, 'locales/en.json'), 'utf8'))).filter(name => name.startsWith('notif.'))) {
  if (!(key in en)) {
    problems.push(key + ' is sent by the server and does not exist')
  }
}
console.log(Object.keys(en).length + ' texts in each language')
if (problems.length > 0) {
  console.error([...new Set(problems)].join('\n'))
  process.exit(1)
}
