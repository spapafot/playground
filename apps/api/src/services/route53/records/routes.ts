import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { AliasTargetsService } from './alias-targets-service.js';
import { aliasKindSchema } from './alias-targets-service.js';
import {
  createRecordsSchema,
  deleteRecordsSchema,
  testRecordSchema,
  updateRecordSchema,
} from './record-schemas.js';
import type { RecordsService } from './records-service.js';

const NO_CONTENT = 204;
const CREATED = 201;

export function createRecordRoutes(records: RecordsService, aliasTargets: AliasTargetsService) {
  return new Hono()
    .get('/hosted-zones/:hostedZoneId/records', async (context) =>
      context.json({ records: await records.listRecords(context.req.param('hostedZoneId')) }),
    )
    .post(
      '/hosted-zones/:hostedZoneId/records',
      validate('json', createRecordsSchema),
      async (context) => {
        const body = context.req.valid('json');
        await records.createRecords(context.req.param('hostedZoneId'), body.records);
        return context.json({ recordCount: body.records.length }, CREATED);
      },
    )
    .put(
      '/hosted-zones/:hostedZoneId/records',
      validate('json', updateRecordSchema),
      async (context) => {
        await records.updateRecord(context.req.param('hostedZoneId'), context.req.valid('json'));
        return context.body(null, NO_CONTENT);
      },
    )
    .post(
      '/hosted-zones/:hostedZoneId/records/delete',
      validate('json', deleteRecordsSchema),
      async (context) => {
        await records.deleteRecords(
          context.req.param('hostedZoneId'),
          context.req.valid('json').records,
        );
        return context.body(null, NO_CONTENT);
      },
    )
    .get(
      '/hosted-zones/:hostedZoneId/test-record',
      validate('query', testRecordSchema),
      async (context) =>
        context.json({
          answer: await records.testRecord(
            context.req.param('hostedZoneId'),
            context.req.valid('query'),
          ),
        }),
    )
    .get('/geo-locations', async (context) =>
      context.json({ geoLocations: await records.listGeoLocations() }),
    )
    .get('/alias-targets/:kind', validate('param', aliasKindSchema), async (context) =>
      context.json({
        aliasTargets: await aliasTargets.listTargets(context.req.valid('param').kind),
      }),
    );
}
