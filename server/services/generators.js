import { InvalidRequestError } from './errors.js';
import { native } from './generators/native.js';
import { inScope, options, valuesFor } from './generators/inputs.js';

const unavailable = () => new InvalidRequestError('Unavailable document.');

async function registry(context) {
  const { container, condo, permissions } = context;
  if (!permissions.includes('write')) return [];
  const all = [...native];
  for (const module of await container.get('module').getGeneratorProviders()) {
    for (const entry of module.documentGenerators) {
      all.push({ ...entry, id: module.id + ':' + entry.id });
    }
  }
  const eligible = [];
  for (const entry of all) {
    if (condo.type !== 'sci' && entry.inputs.some(key => ['lease', 'property'].includes(key))) continue;
    if (!entry.available || await entry.available(context)) eligible.push(entry);
  }
  return eligible;
}

export async function catalogue(context) {
  return (await registry(context)).map(({ id, category, categoryTitle, icon, inputs, title, hint, capabilities, editor, label }) => ({
    id, category, categoryTitle, icon, inputs, title, hint, capabilities, editor,
    ...(!title && { label: label ? label(context) : id })
  }));
}

async function resolve(context, id) {
  const generator = (await registry(context)).find(entry => entry.id === id);
  if (!generator) throw unavailable();
  return generator;
}

export async function choices(context, id, key, lease) {
  const generator = await resolve(context, id);
  if (!generator.inputs.includes(key)) throw unavailable();
  return options(context, generator, key, lease);
}

export async function generate(context, id, body, archive = false) {
  const generator = await resolve(context, id);
  const { capabilities, inputs, editor, execute } = generator;
  const { share = false, ...fields } = body;
  if (!capabilities[archive ? 'archive' : 'preview'] || typeof share !== 'boolean' || (share && (!archive || !capabilities.share))) throw unavailable();
  if (editor) return execute(context, body, archive);
  const values = valuesFor(inputs, fields);
  if (!await inScope(context, generator, values)) return null;
  if (execute) return execute(context, values, archive);

  const { container, condo } = context;
  const result = await generator.generate(context, values);
  if (!result) return null;
  const { content, name, category = 'misc' } = result;
  if (!Buffer.isBuffer(content) || !name || typeof name !== 'string') throw new Error('Invalid generator result.');
  if (!archive) return { filetype: 'pdf', volatile: true, content };
  const documents = container.get('document');
  const file = await documents.writeFile(condo._id, content);
  try {
    const doc = await documents.create(condo._id, file, { filetype: 'pdf', name, category, ...(!share && { forusers: [] }) });
    return { document: doc._id };
  } catch (error) {
    await documents.removeFile(condo._id, file);
    throw error;
  }
}
