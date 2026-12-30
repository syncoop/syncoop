import Joi from 'joi';

const identifier = Joi.string().pattern(/^[a-z][a-z0-9-]{0,63}$/);
const label = Joi.object({ en: Joi.string().max(250).required(), fr: Joi.string().max(250).required() });
const schema = Joi.array().unique('id').items(Joi.object({
  id: identifier.required(),
  category: identifier.required(),
  categoryTitle: label,
  icon: Joi.string().pattern(/^mdi-[a-z0-9-]+$/).required(),
  title: label.required(),
  hint: label,
  inputs: Joi.array().unique().items(Joi.string().valid('exercise', 'year', 'lease', 'period', 'property', 'owner', 'meter', 'dateRange', 'text')).required(),
  capabilities: Joi.object({
    preview: Joi.boolean().required(), archive: Joi.boolean().required(), share: Joi.boolean().required()
  }).required(),
  available: Joi.function(),
  generate: Joi.function().required()
}));

export function validGenerators(list = []) {
  return !schema.validate(list, { convert: false }).error && list.every(({ inputs, capabilities: c }) =>
    (!inputs.includes('period') || inputs.indexOf('lease') >= 0 && inputs.indexOf('lease') < inputs.indexOf('period')) &&
    (c.archive || c.preview) && (!c.share || c.archive));
}
