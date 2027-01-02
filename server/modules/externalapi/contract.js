import * as z from 'zod';

const transaction = z.enum(['rent', 'sale']);
const page = { limit: z.string().regex(/^(?:[1-9]|[1-9][0-9]|100)$/).optional(), after: z.string().regex(/^[a-f0-9]{24}$/).optional() };
const identity = { id: z.string(), name: z.string() };
export const resources = {
  organisation: {
    summary: 'Read the organisation that granted access', schema: z.strictObject(identity)
  },
  entities: {
    summary: 'List active portfolio entities', query: page, schema: z.strictObject(identity)
  },
  contacts: {
    summary: 'List agency contacts across the active portfolio', query: page,
    schema: z.strictObject({ ...identity, email: z.string(), phone: z.string().optional() })
  },
  listings: {
    summary: 'List eligible public website listings. Prices are in euro cents, monthly for rentals.',
    query: { ...page, after: z.string().regex(/^[a-f0-9]{20}$/).optional(), transaction },
    schema: z.strictObject({ id: z.string(), transaction, title: z.string(), city: z.string(), priceCents: z.number().int(), url: z.string() })
  }
};

export const scopes = {};
for (const [name, resource] of Object.entries(resources)) {
  resource.scope = name + ':read';
  scopes[resource.scope] = resource.summary;
  resource.input = z.strictObject(resource.query || {});
  resource.output = resource.query ? z.strictObject({ items: z.array(resource.schema), next: z.string().nullable() }) : resource.schema;
}

export const apiCommand = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), name: z.string().trim().min(1).max(100),
    scopes: z.array(z.enum(Object.keys(scopes))).min(1).max(Object.keys(scopes).length) }),
  z.strictObject({ action: z.literal('revoke'), client: z.string().regex(/^[a-f0-9]{24}$/) })
]);
