import type { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import { OutputFormat } from '@aws-sdk/client-cloudwatch-logs';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { editBody } from '../../shared/edit-body.js';
import { loadedSchema } from '../cloudfront-schemas.js';
import { saveDistribution } from '../distributions/distribution-store.js';
import { changeLegacyLogging, legacyLoggingFields } from './legacy-logging.js';
import type { LogDeliveriesService } from './log-deliveries-service.js';

const CREATED = 201;
const NO_CONTENT = 204;
const MAX_SUFFIX_PATH_LENGTH = 256;

const deliveryFields = {
  fields: z.array(z.string().min(1)).min(1, 'Choose at least one field'),
  fieldDelimiter: z.string(),
  suffixPath: z.string().max(MAX_SUFFIX_PATH_LENGTH),
  isHiveCompatible: z.boolean(),
};
const newDeliverySchema = z.object({
  ...deliveryFields,
  bucketName: z.string().min(1),
  prefix: z.string(),
  outputFormat: z.enum(OutputFormat),
});

/** Where the access logs of a distribution go. Below "/distributions". */
export function createLoggingRoutes(
  getClient: () => CloudFrontClient,
  logDeliveries: LogDeliveriesService,
) {
  return new Hono()
    .get('/:id/log-deliveries', async (c) =>
      c.json({ logDeliveries: await logDeliveries.listLogDeliveries(c.req.param('id')) }),
    )
    .post('/:id/log-deliveries', validate('json', newDeliverySchema), async (c) =>
      c.json(
        {
          logDelivery: await logDeliveries.createLogDelivery(
            c.req.param('id'),
            c.req.valid('json'),
          ),
        },
        CREATED,
      ),
    )
    .put(
      '/:id/log-deliveries/:deliveryId',
      validate('json', editBody(deliveryFields, loadedSchema(deliveryFields))),
      async (c) => {
        const { id, deliveryId } = c.req.param();
        await logDeliveries.updateLogDelivery(id, deliveryId, c.req.valid('json'));
        return c.body(null, NO_CONTENT);
      },
    )
    .delete('/:id/log-deliveries/:deliveryId', async (c) => {
      const { id, deliveryId } = c.req.param();
      await logDeliveries.deleteLogDelivery(id, deliveryId);
      return c.body(null, NO_CONTENT);
    })
    .put(
      '/:id/legacy-logging',
      validate('json', editBody(legacyLoggingFields, loadedSchema(legacyLoggingFields))),
      async (c) => {
        const { loaded, ...edited } = c.req.valid('json');
        await saveDistribution(getClient, c.req.param('id'), (config) =>
          changeLegacyLogging(config, { edited, loaded }),
        );
        return c.body(null, NO_CONTENT);
      },
    );
}
