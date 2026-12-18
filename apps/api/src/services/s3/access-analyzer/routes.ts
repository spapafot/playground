import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { S3AreaRoutes } from '../shared/s3-area-context.js';
import {
  blockBucketPublicAccess,
  createAccountAnalyzer,
  deleteAnalyzer,
  getAccountAnalyzer,
  listBucketFindings,
} from './access-analyzer-service.js';

const ANALYZER_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]{0,254}$/;

const createAnalyzerSchema = z.object({ name: z.string().regex(ANALYZER_NAME_PATTERN) });

/** IAM Access Analyzer for S3: the account's analyzer and its findings about buckets. */
export const createAccessAnalyzerRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get('/access-analyzer', async (c) => c.json({ analyzer: await getAccountAnalyzer(context) }))
    .post('/access-analyzer', validate('json', createAnalyzerSchema), async (c) => {
      const { name } = c.req.valid('json');
      await createAccountAnalyzer(context, name);
      return c.json({ analyzer: { name } }, 201);
    })
    .get('/access-analyzer/findings', async (c) =>
      c.json({ findings: await listBucketFindings(context) }),
    )
    .post('/access-analyzer/buckets/:bucket/block-public-access', async (c) => {
      await blockBucketPublicAccess(context, c.req.param('bucket'));
      return c.body(null, 204);
    })
    .delete('/access-analyzer/analyzers/:name', async (c) => {
      await deleteAnalyzer(context, c.req.param('name'));
      return c.body(null, 204);
    });
