import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { S3TableIntegrationSourcesService } from './s3-table-integration-sources-service.js';

// CloudWatch Logs' rules: a name in letters, numbers and underscores, a type in lower case
const DATA_SOURCE_NAME_PATTERN = /^[A-Za-z0-9_]+$/;
const DATA_SOURCE_TYPE_PATTERN = /^[a-z0-9_]+$/;

export const associateDataSourceSchema = z.object({
  name: z
    .string()
    .min(1, 'Enter a data source name.')
    .regex(
      DATA_SOURCE_NAME_PATTERN,
      'Data source names can contain only letters, numbers and underscores.',
    ),
  type: z
    .string()
    .min(1, 'Enter a data source type.')
    .regex(
      DATA_SOURCE_TYPE_PATTERN,
      'Data source types can contain only lowercase letters, numbers and underscores.',
    ),
});

const SOURCES_PATH = '/telemetry/s3-table-integrations/:arn/sources';

/**
 * The data sources an S3 table integration delivers to its tables, under the integration's ARN.
 * An association's identifier names it on its own; the ARN keeps the path under its integration.
 */
export function createS3TableIntegrationSourceRoutes(sources: S3TableIntegrationSourcesService) {
  return new Hono()
    .get(SOURCES_PATH, async (context) =>
      context.json({ sources: await sources.listSources(context.req.param('arn')) }),
    )
    .post(SOURCES_PATH, validate('json', associateDataSourceSchema), async (context) =>
      context.json(
        {
          identifier: await sources.associateSource(
            context.req.param('arn'),
            context.req.valid('json'),
          ),
        },
        201,
      ),
    )
    .delete(`${SOURCES_PATH}/:identifier`, async (context) => {
      await sources.disassociateSource(context.req.param('identifier'));
      return context.body(null, 204);
    });
}
