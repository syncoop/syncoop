import Joi from 'joi';
import { leases, properties, toId } from '../../db/sci.js';
import { InvalidRequestError } from '../errors.js';

const id = Joi.string().hex().length(24);
const day = Joi.string().isoDate().length(10);
const types = {
  year: Joi.number().integer().min(2000).max(2100),
  dateRange: Joi.object({ from: day.required(), to: day.required() }).custom((v, helpers) =>
    v.from <= v.to && [v.from, v.to].every(d => new Date(d).toISOString().startsWith(d)) ? v : helpers.error('any.invalid')),
  text: Joi.string().trim().max(4000)
};

export function valuesFor(inputs, body) {
  const fields = Object.fromEntries(inputs.map(key => [key, (types[key] || id).required()]));
  const { error, value } = Joi.object(fields).validate(body, { convert: false });
  if (error) throw new InvalidRequestError(error.message);
  return value;
}

export async function options({ container, condo }, generator, key, lease) {
  const { _id } = condo;
  const item = (row, label) => ({ value: String(row._id), title: label });
  switch (key) {
    case 'exercise':
      return (await container.get('accounting').getAllExercises(_id, ['opened', 'closed']))
        .sort((a, b) => Number(b.state === 'opened') - Number(a.state === 'opened') || b.fromdate - a.fromdate)
        .map(row => item(row, row.label));
    case 'property':
      return (await properties.getAll(_id)).map(row => item(row, row.label));
    case 'owner':
      return (await container.get('mail').getPeople(condo)).filter(p => p.owner && !p.ended)
        .map(p => ({ value: String(p.owner), title: p.name }));
    case 'meter':
      return (await container.get('meter').getAll(condo)).map(row => item(row, row.number));
    case 'lease': {
      const places = new Map((await properties.getAll(_id)).map(p => [String(p._id), p.label]));
      return (await leases.getAll(_id, {}, { num: 1 })).filter(row => !generator.eligibleLease || generator.eligibleLease(row)).map(row => item(row, [
        container.get('rental').getTenantName(row), places.get(String(row.property)), row.startdate.toISOString().slice(0, 10)
      ].filter(Boolean).join(' · ')));
    }
    case 'period': {
      if (id.required().validate(lease).error) throw new InvalidRequestError('Missing lease.');
      const rental = await container.get('rental').getById(_id, toId(lease));
      if (!rental) return [];
      return rental.calls.filter(row => !row.canceled && (generator.accepts ? generator.accepts(row, rental) : row.type === 'rent'))
        .reverse().map(row => ({ ...item(row, row.period), ...(generator.id === 'receipt' && row.receipt && { document: row.receipt }) }));
    }
    default: throw new InvalidRequestError('Unknown selector.');
  }
}

export async function inScope(context, generator, values) {
  for (const key of generator.inputs) {
    if (!types[key] && !(await options(context, generator, key, values.lease)).some(o => o.value === values[key])) return false;
  }
  return true;
}
