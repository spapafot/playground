import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { IMAGE_SCOPES, createImagesService } from './images-service.js';

const IMAGE_ID_PATTERN = /^ami-[0-9a-f]+$/;

const imageParam = z.object({
  imageId: z.string().regex(IMAGE_ID_PATTERN, 'Expected an AMI ID such as ami-0123abcd'),
});

const scopeQuery = z.object({ scope: z.enum(IMAGE_SCOPES).default('self') });

/** Mounted at /api/ec2/images; read-only, because the emulator cannot create or copy AMIs. */
export function createImagesRoutes(clients: Ec2Context) {
  const service = createImagesService(clients.ec2);
  return new Hono()
    .get('/', validate('query', scopeQuery), async (context) =>
      context.json({ images: await service.listImages(context.req.valid('query').scope) }),
    )
    .get('/:imageId', validate('param', imageParam), async (context) =>
      context.json({ image: await service.getImage(context.req.valid('param').imageId) }),
    );
}
