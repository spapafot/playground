import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { saveTagsSchema, tagsSchema } from '../common-schemas.js';
import type { ClientCertificatesService } from './client-certificates-service.js';

const MAX_DESCRIPTION_LENGTH = 1024;

const description = z.string().max(MAX_DESCRIPTION_LENGTH);

export const generateClientCertificateSchema = z.object({
  description,
  tags: tagsSchema.shape.tags,
});

export const updateClientCertificateSchema = z.object({ description });

const certificateParams = z.object({ certificateId: z.string().min(1) });

/** Client certificates of REST API stages (/client-certificates). */
export function createClientCertificateRoutes(service: ClientCertificatesService) {
  return new Hono()
    .get('/', async (context) =>
      context.json({ clientCertificates: await service.listClientCertificates() }),
    )
    .post('/', validate('json', generateClientCertificateSchema), async (context) => {
      const clientCertificate = await service.generateClientCertificate(context.req.valid('json'));
      return context.json({ clientCertificate }, 201);
    })
    .get('/:certificateId', validate('param', certificateParams), async (context) =>
      context.json({
        clientCertificate: await service.getClientCertificate(
          context.req.valid('param').certificateId,
        ),
      }),
    )
    .put(
      '/:certificateId',
      validate('param', certificateParams),
      validate('json', updateClientCertificateSchema),
      async (context) => {
        const clientCertificate = await service.updateDescription(
          context.req.valid('param').certificateId,
          context.req.valid('json').description,
        );
        return context.json({ clientCertificate });
      },
    )
    .put(
      '/:certificateId/tags',
      validate('param', certificateParams),
      validate('json', saveTagsSchema),
      async (context) => {
        const { tags, loaded } = context.req.valid('json');
        await service.setTags(context.req.valid('param').certificateId, tags, loaded);
        return context.body(null, 204);
      },
    )
    .delete('/:certificateId', validate('param', certificateParams), async (context) => {
      await service.deleteClientCertificate(context.req.valid('param').certificateId);
      return context.body(null, 204);
    });
}
