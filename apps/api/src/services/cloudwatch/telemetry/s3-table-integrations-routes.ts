import { SSEAlgorithm } from '@aws-sdk/client-observabilityadmin';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { S3TableIntegrationsService } from './s3-table-integrations-service.js';
import { KMS_KEY_ARN_PATTERN, MAX_KMS_KEY_ARN_LENGTH } from './telemetry-schemas.js';

const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;
const ROLE_ARN_PATTERN = /^arn:aws[\w-]*:iam::\d{12}:role\/.+$/;
const KMS_KEY_MESSAGE =
  'Enter the ARN of a KMS key, such as arn:aws:kms:us-east-1:111122223333:key/<key id>.';

const integrationRole = z.union([
  z.object({ roleArn: z.string().regex(ROLE_ARN_PATTERN, 'Choose an IAM role.') }),
  z.object({
    newRoleName: z
      .string()
      .regex(ROLE_NAME_PATTERN, 'Role names use up to 64 letters, numbers and +=,.@_-'),
  }),
]);

// S3 managed keys take no KMS key; a KMS key is the customer managed key the tables use
const integrationEncryption = z.discriminatedUnion('algorithm', [
  z.object({ algorithm: z.literal(SSEAlgorithm.SSE_S3), kmsKeyArn: z.null() }),
  z.object({
    algorithm: z.literal(SSEAlgorithm.SSE_KMS),
    kmsKeyArn: z
      .string()
      .trim()
      .max(MAX_KMS_KEY_ARN_LENGTH, KMS_KEY_MESSAGE)
      .regex(KMS_KEY_ARN_PATTERN, KMS_KEY_MESSAGE),
  }),
]);

export const createS3TableIntegrationSchema = z.object({
  role: integrationRole,
  encryption: integrationEncryption,
});

/** S3 table integrations on the Ingestion page; an integration is named by its ARN. */
export function createS3TableIntegrationRoutes(integrations: S3TableIntegrationsService) {
  return new Hono()
    .get('/telemetry/s3-table-integrations', async (context) =>
      context.json({ integrations: await integrations.listIntegrations() }),
    )
    .post(
      '/telemetry/s3-table-integrations',
      validate('json', createS3TableIntegrationSchema),
      async (context) =>
        context.json(
          { integration: await integrations.createIntegration(context.req.valid('json')) },
          201,
        ),
    )
    .get('/telemetry/s3-table-integrations/:arn', async (context) =>
      context.json({ integration: await integrations.getIntegration(context.req.param('arn')) }),
    )
    .delete('/telemetry/s3-table-integrations/:arn', async (context) => {
      await integrations.deleteIntegration(context.req.param('arn'));
      return context.body(null, 204);
    });
}
