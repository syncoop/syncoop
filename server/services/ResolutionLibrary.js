import Joi from 'joi';
import db, { id } from '../db/connection.js';
import { variableNames } from './assemblytemplates.js';
import { getDay } from './assemblyrules.js';
import { InvalidRequestError, RuleError } from './errors.js';

const library = db.get('resolutiontemplates');
library.createIndex({ condo: 1 });
library.createIndex({ organisation: 1 });
const schema = Joi.object({
  label: Joi.string().trim().min(1).max(300).required(),
  category: Joi.string().trim().max(100).allow('').default(''),
  description: Joi.string().trim().max(20000).required(),
  majority: Joi.string().valid('none', 'simple', 'absolute', 'double', 'unanimity').required(),
  scope: Joi.string().valid('condo', 'organisation').required()
});
const local = ['copropriete.nom', 'assemblee.date', 'assemblee.lieu', 'assemblee.titre'];
const variables = [...local, ...variableNames].sort();
const scope = condo => condo.hoa ? { $or: [{ condo: condo._id }, { organisation: condo.hoa }] } : { condo: condo._id };

export async function listTemplates(condo) {
  const list = await library.find(scope(condo), { sort: { category: 1, label: 1 } });
  return { variables, list: list.map(({ _id, label, category, description, majority, scope }) => ({ _id, label, category, description, majority, scope })) };
}

export async function saveTemplate(condo, body, key) {
  const { value, error } = schema.validate(body);
  if (error || (value.scope === 'organisation' && !condo.hoa)) throw new InvalidRequestError('Invalid template.');
  const rest = value.description.replace(/\{\{([\w.]+)\}\}/g, (token, name) => variables.includes(name) ? '' : token);
  if (rest.includes('{{') || rest.includes('}}')) throw new InvalidRequestError('Unknown variable.');
  const owner = value.scope === 'organisation' ? { organisation: condo.hoa } : { condo: condo._id };
  if (key) return library.update({ _id: id(key), ...owner }, { $set: value });
  return library.insert({ ...value, ...owner });
}

export function deleteTemplate(condo, key) {
  return library.remove({ ...scope(condo), _id: id(key) });
}

export async function addTemplate(container, condo, assemblyid, key) {
  const template = await library.findOne({ ...scope(condo), _id: id(key) });
  if (!template) return null;
  const service = container.get('assembly');
  const assembly = await service.getById(condo._id, assemblyid);
  if (assembly?.state !== 'draft') throw new RuleError('assembly_state', 'Only a draft can be changed.');
  const known = {
    'copropriete.nom': condo.name, 'assemblee.titre': assembly.label, 'assemblee.lieu': assembly.place,
    'assemblee.date': getDay(assembly.date).split('-').reverse().join('/')
  };
  const description = template.description.replace(/\{\{([\w.]+)\}\}/g, (_, key) =>
    (Object.hasOwn(known, key) && known[key]) || '[À compléter : ' + key + ']');
  return service.createAgendaItem(condo._id, assembly._id, {
    level: 0, label: template.label, description, majority: template.majority, state: 'opened'
  });
}
