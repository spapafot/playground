import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LookupTablesService } from './lookup-tables-service.js';

/** CreateLookupTable's limits: the name pattern, 1,024-character descriptions, 10 MB of CSV. */
const NAME_PATTERN = /^[a-zA-Z0-9_]{1,256}$/;
const MAX_DESCRIPTION_LENGTH = 1024;
const MAX_TABLE_BODY_LENGTH = 10 * 1024 * 1024;

const tableSettings = {
  description: z.string().max(MAX_DESCRIPTION_LENGTH).default(''),
  tableBody: z
    .string()
    .max(MAX_TABLE_BODY_LENGTH, 'The CSV content can be up to 10 MB')
    .refine((body) => body.trim().length > 0, 'Enter the CSV content, with a header row first'),
};

const createSchema = z.object({
  name: z.string().regex(NAME_PATTERN, 'Names use up to 256 letters, numbers and underscores'),
  ...tableSettings,
});
const updateSchema = z.object({
  ...tableSettings,
  loaded: z.object({ description: z.string(), tableBody: z.string() }).optional(),
});

/** Lookup tables for Logs Insights queries, mounted under /logs. */
export function createLookupTableRoutes(service: LookupTablesService) {
  return new Hono()
    .get('/lookup-tables', async (context) =>
      context.json({ lookupTables: await service.listLookupTables() }),
    )
    .get('/lookup-tables/:name', async (context) =>
      context.json({ lookupTable: await service.getLookupTable(context.req.param('name')) }),
    )
    .post('/lookup-tables', validate('json', createSchema), async (context) => {
      const { name, ...input } = context.req.valid('json');
      const lookupTable = await service.createLookupTable(name, input);
      return context.json({ lookupTable }, 201);
    })
    .put('/lookup-tables/:name', validate('json', updateSchema), async (context) => {
      const { loaded, ...edited } = context.req.valid('json');
      const lookupTable = await service.updateLookupTable(
        context.req.param('name'),
        edited,
        loaded,
      );
      return context.json({ lookupTable });
    })
    .delete('/lookup-tables/:name', async (context) => {
      await service.deleteLookupTable(context.req.param('name'));
      return context.body(null, 204);
    });
}
