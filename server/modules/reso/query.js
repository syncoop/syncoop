import { schema, keyOf, relations } from './schema.js';

export class QueryError extends Error {}
function check(ok) {
  if (!ok) throw new QueryError('Unsupported or invalid OData query.');
}

function scalar(value, type) {
  if (value === 'null') return null;
  if (type === 'Edm.String') {
    check(/^'(?:[^']|'')*'$/.test(value));
    return value.slice(1, -1).replaceAll("''", "'");
  }
  if (type.startsWith('Edm.Date')) {
    check(/^\d{4}-\d\d-\d\d/.test(value) && Number.isFinite(Date.parse(value)));
    return new Date(value).toISOString().slice(0, type === 'Edm.Date' ? 10 : 24);
  }
  check(/^-?\d+(\.\d+)?$/.test(value) && Number.isFinite(+value));
  return Number(value);
}

// Parse a bounded comparison grammar. Only declared fields and fixed operators reach Mongo.
function filter(text, field) {
  check(text.length <= 2048);
  const tokens = text.match(/'(?:[^']|'')*'|[(),]|[^\s(),']+|'/g) || [];
  check(tokens.length && tokens.length <= 128);
  let i = 0;
  const ops = { eq: '$eq', ne: '$ne', gt: '$gt', ge: '$gte', lt: '$lt', le: '$lte' };
  function atom() {
    const key = tokens[i++];
    if (key === '(') {
      const result = or();
      check(tokens[i++] === ')');
      return result;
    }
    const type = field(key);
    const op = tokens[i++];
    if (op === 'in') {
      check(tokens[i++] === '(');
      const values = [];
      do {
        check(i < tokens.length);
        values.push(scalar(tokens[i++], type));
      } while (tokens[i++] === ',');
      check(tokens[i - 1] === ')');
      return { ['row.' + key]: { $in: values } };
    }
    check(Object.hasOwn(ops, op) && i < tokens.length);
    return { ['row.' + key]: { [ops[op]]: scalar(tokens[i++], type) } };
  }
  function chain(next, op) {
    const parts = [next()];
    while (tokens[i] === op) {
      i++;
      parts.push(next());
    }
    return parts.length === 1 ? parts[0] : { ['$' + op]: parts };
  }
  const or = () => chain(() => chain(atom, 'and'), 'or');
  const result = or();
  check(i === tokens.length);
  return result;
}

export function parseQuery(resource, input, path, maxPage = 100) {
  const match = /^([A-Za-z]+)(?:\(('(?:[^']|'')*'|\d+)\))?$/.exec(resource);
  check(match && Object.hasOwn(schema, match[1]));
  const [, name, key] = match;
  const fields = schema[name];
  const primary = keyOf(name);
  for (const [k, v] of Object.entries(input)) {
    check(['$filter', '$select', '$orderby', '$count', '$top', '$skip', '$expand', '$format'].includes(k) && typeof v === 'string');
  }
  check(input.$format === undefined || input.$format === 'json');
  check(input.$count === undefined || ['true', 'false'].includes(input.$count));
  const field = k => {
    check(Object.hasOwn(fields, k) && !fields[k].startsWith('Collection'));
    return fields[k];
  };
  const list = text => text.split(',').map(s => s.trim());
  const select = input.$select && input.$select !== '*' ? list(input.$select) : Object.keys(fields);
  check(select.every(k => Object.hasOwn(fields, k)));
  const expand = input.$expand ? list(input.$expand) : [];
  check(expand.every(k => name === 'Property' && Object.hasOwn(relations, k)));
  const sort = {};
  if (input.$orderby) {
    const order = list(input.$orderby);
    check(order.length <= 8);
    for (const term of order) {
      const [k, direction = 'asc', ...rest] = term.split(/\s+/);
      field(k);
      check(!rest.length && ['asc', 'desc'].includes(direction));
      sort['row.' + k] = direction === 'asc' ? 1 : -1;
    }
  }
  sort['row.' + primary] ??= 1;
  const number = (v, fallback) => {
    if (v === undefined) return fallback;
    check(/^\d{1,9}$/.test(v));
    return Number(v);
  };
  const top = number(input.$top, Infinity);
  const skip = number(input.$skip, 0);
  const size = Math.min(maxPage, top);
  const where = input.$filter === undefined ? {} : filter(input.$filter, field);
  if (key) {
    check(!input.$filter && !skip && top === Infinity && !input.$count);
    where['row.' + primary] = scalar(key, fields[primary]);
  }
  function format(rows, count) {
    const context = path + '/$metadata#' + name + (key ? '/$entity' : '');
    const value = rows.slice(0, size).map(row => Object.fromEntries([...select, ...expand]
      .filter(k => row[k] !== undefined).map(k => [k, row[k]])));
    if (key) return value.length ? { '@odata.context': context, ...value[0] } : null;
    const result = { '@odata.context': context, value };
    if (input.$count === 'true') result['@odata.count'] = count;
    if (rows.length > size && top > size) {
      const params = new URLSearchParams(input);
      params.set('$skip', skip + size);
      if (Number.isFinite(top)) params.set('$top', top - size);
      result['@odata.nextLink'] = path + '/' + name + '?' + params;
    }
    return result;
  }
  return { name, where, sort, skip, limit: size + 1, expand, count: input.$count === 'true', format };
}
