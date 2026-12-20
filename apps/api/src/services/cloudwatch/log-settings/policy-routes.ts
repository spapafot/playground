import type { Processor } from '@aws-sdk/client-cloudwatch-logs';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { logGroupName } from '../logs/routes.js';
import { type DataProtectionService, MANAGED_DATA_IDENTIFIERS } from './data-protection-service.js';
import type { FieldIndexesService } from './field-indexes-service.js';
import { logEventMessages } from './log-settings-schemas.js';
import type { TransformerService } from './transformer-service.js';

const MAX_INDEXED_FIELDS = 20;
const MAX_FIELD_NAME_LENGTH = 100;
const MAX_PROCESSORS = 20;

const dataProtectionSchema = z.object({
  dataIdentifiers: z
    .array(z.enum(MANAGED_DATA_IDENTIFIERS))
    .min(1, 'Choose at least one data identifier'),
  auditLogGroupName: logGroupName.nullable().optional(),
});

const indexPolicySchema = z.object({
  fields: z
    .array(
      z
        .string()
        .trim()
        .min(1, 'Enter a field name')
        .max(MAX_FIELD_NAME_LENGTH, `Field names can be up to ${MAX_FIELD_NAME_LENGTH} characters`),
    )
    .min(1, 'Add at least one field')
    .max(MAX_INDEXED_FIELDS, `Index up to ${MAX_INDEXED_FIELDS} fields`)
    .refine((fields) => new Set(fields).size === fields.length, {
      message: 'Each field can be indexed once',
    }),
});

/** Processors are checked by the service itself, which names the processor at fault. */
const processors = z
  .array(z.record(z.string(), z.unknown()))
  .min(1, 'Add at least one processor')
  .max(MAX_PROCESSORS, `A transformer can have up to ${MAX_PROCESSORS} processors`)
  .transform((value) => value as Processor[]);

const transformerSchema = z.object({ processors });
const testTransformerSchema = z.object({ processors, logEventMessages });

export interface PolicyServices {
  dataProtection: DataProtectionService;
  fieldIndexes: FieldIndexesService;
  transformer: TransformerService;
}

/** The log group policies: data protection, field indexes and the transformer. */
export function createPolicyRoutes({ dataProtection, fieldIndexes, transformer }: PolicyServices) {
  return new Hono()
    .get('/log-groups/:name/data-protection-policy', async (context) =>
      context.json({ policy: await dataProtection.getPolicy(context.req.param('name')) }),
    )
    .put(
      '/log-groups/:name/data-protection-policy',
      validate('json', dataProtectionSchema),
      async (context) => {
        const input = context.req.valid('json');
        const policy = await dataProtection.putPolicy(context.req.param('name'), {
          dataIdentifiers: input.dataIdentifiers,
          auditLogGroupName: input.auditLogGroupName ?? null,
        });
        return context.json({ policy });
      },
    )
    .delete('/log-groups/:name/data-protection-policy', async (context) => {
      await dataProtection.deletePolicy(context.req.param('name'));
      return context.body(null, 204);
    })
    .get('/log-groups/:name/field-indexes', async (context) => {
      const settings = await fieldIndexes.getFieldIndexes(context.req.param('name'));
      return context.json({ indexPolicy: settings.policy, fieldIndexes: settings.fieldIndexes });
    })
    .put('/log-groups/:name/index-policy', validate('json', indexPolicySchema), async (context) => {
      await fieldIndexes.putIndexPolicy(
        context.req.param('name'),
        context.req.valid('json').fields,
      );
      return context.body(null, 204);
    })
    .delete('/log-groups/:name/index-policy', async (context) => {
      await fieldIndexes.deleteIndexPolicy(context.req.param('name'));
      return context.body(null, 204);
    })
    .get('/log-groups/:name/transformer', async (context) =>
      context.json({ transformer: await transformer.getTransformer(context.req.param('name')) }),
    )
    .put('/log-groups/:name/transformer', validate('json', transformerSchema), async (context) => {
      await transformer.putTransformer(
        context.req.param('name'),
        context.req.valid('json').processors,
      );
      return context.body(null, 204);
    })
    .delete('/log-groups/:name/transformer', async (context) => {
      await transformer.deleteTransformer(context.req.param('name'));
      return context.body(null, 204);
    })
    .post('/transformers/test', validate('json', testTransformerSchema), async (context) => {
      const input = context.req.valid('json');
      return context.json({
        transformedLogs: await transformer.testTransformer(
          input.processors,
          input.logEventMessages,
        ),
      });
    });
}
