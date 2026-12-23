import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { changesSchema } from '../changes-schema.js';
import { normalizeIpv6Cidr } from '../vpc-cidrs.js';
import type { VpcContext } from '../vpc-context.js';
import { ipv4CidrSchema, ipv6CidrSchema, prefixListIdSchema, tagsSchema } from '../vpc-ids.js';
import {
  createPrefixList,
  deletePrefixList,
  getPrefixList,
  listPrefixListAssociations,
  listPrefixListEntries,
  listPrefixLists,
  resizePrefixList,
  restorePrefixListVersion,
  updatePrefixList,
} from './prefix-lists-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_NAME_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 255;
/** The console's limit; the emulator takes more. */
const MAX_ENTRIES = 1000;
/** What one CreateManagedPrefixList call takes. */
const MAX_NEW_ENTRIES = 100;
const RESERVED_PREFIX = 'com.amazonaws';

const listParam = z.object({ prefixListId: prefixListIdSchema });
const versionSchema = z.coerce.number().int().min(1);

const prefixListNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_NAME_LENGTH)
  .refine((name) => !name.startsWith(RESERVED_PREFIX), `Cannot start with ${RESERVED_PREFIX}`);
const maxEntriesSchema = z.int().min(1).max(MAX_ENTRIES);

const entrySchema = z.object({
  // One spelling: a second one of a saved block would look like a new entry
  cidr: z.union([ipv4CidrSchema, ipv6CidrSchema.transform(normalizeIpv6Cidr)], {
    error: 'Expected a CIDR block',
  }),
  description: z.string().trim().max(MAX_DESCRIPTION_LENGTH).nullable(),
});
const entriesSchema = z
  .array(entrySchema)
  .max(MAX_ENTRIES)
  .refine(
    (entries) => new Set(entries.map((entry) => entry.cidr)).size === entries.length,
    'Each CIDR block can be in the list once',
  );

const createSchema = z
  .object({
    name: prefixListNameSchema,
    addressFamily: z.enum(['IPv4', 'IPv6']),
    maxEntries: maxEntriesSchema,
    entries: entriesSchema.max(MAX_NEW_ENTRIES).default([]),
    tags: tagsSchema.default([]),
  })
  .refine((input) => input.entries.length <= input.maxEntries, {
    path: ['entries'],
    message: 'More entries than the maximum',
  });

/** The version that a page showed when it opened. */
const shownVersionSchema = z.int().min(1);

const updateSchema = changesSchema({
  name: prefixListNameSchema,
  contents: z.object({ entries: entriesSchema, version: shownVersionSchema }),
});
const restoreSchema = z.object({ version: z.int().min(1), currentVersion: shownVersionSchema });

/** /api/vpc/managed-prefix-lists: the lists of the account and, read-only, those of AWS. */
export function createPrefixListsRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({ prefixLists: await listPrefixLists(context.ec2()) }),
    )
    .post('/', validate('json', createSchema), async (request) => {
      const prefixList = await createPrefixList(context.ec2(), request.req.valid('json'));
      return request.json({ prefixList }, HTTP_CREATED);
    })
    .get('/:prefixListId', validate('param', listParam), async (request) =>
      request.json({
        prefixList: await getPrefixList(context.ec2(), request.req.valid('param').prefixListId),
      }),
    )
    .get(
      '/:prefixListId/entries',
      validate('param', listParam),
      validate('query', z.object({ version: versionSchema.optional() })),
      async (request) =>
        request.json({
          entries: await listPrefixListEntries(
            context.ec2(),
            request.req.valid('param').prefixListId,
            request.req.valid('query').version,
          ),
        }),
    )
    .get('/:prefixListId/associations', validate('param', listParam), async (request) =>
      request.json({
        associations: await listPrefixListAssociations(
          context.ec2(),
          request.req.valid('param').prefixListId,
        ),
      }),
    )
    .patch(
      '/:prefixListId',
      validate('param', listParam),
      validate('json', updateSchema),
      async (request) => {
        const { prefixListId } = request.req.valid('param');
        await updatePrefixList(context.ec2(), prefixListId, request.req.valid('json'));
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .put(
      '/:prefixListId/max-entries',
      validate('param', listParam),
      validate('json', z.object({ maxEntries: maxEntriesSchema })),
      async (request) => {
        const { prefixListId } = request.req.valid('param');
        await resizePrefixList(context.ec2(), prefixListId, request.req.valid('json').maxEntries);
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .post(
      '/:prefixListId/restore',
      validate('param', listParam),
      validate('json', restoreSchema),
      async (request) => {
        const { prefixListId } = request.req.valid('param');
        await restorePrefixListVersion(context.ec2(), prefixListId, request.req.valid('json'));
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .delete('/:prefixListId', validate('param', listParam), async (request) => {
      await deletePrefixList(context.ec2(), request.req.valid('param').prefixListId);
      return request.body(null, HTTP_NO_CONTENT);
    });
}
