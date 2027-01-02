import * as z from 'zod';

export const ref = z.string().regex(/^[a-f0-9]{24}$/);
const transaction = z.enum(['rent', 'sale']);
const label = z.string().trim().min(1).max(100);
const instant = z.iso.datetime({ offset: true });
export const resoCommand = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), transaction, name: label }),
  z.strictObject({ action: z.literal('revoke'), client: ref }),
  z.strictObject({ action: z.literal('public'), transaction, listing: ref, member: label.optional(), start: instant.optional(), end: instant.optional() })
]);
