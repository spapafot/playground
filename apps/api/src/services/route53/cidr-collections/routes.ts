import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { CidrCollectionsService } from './cidr-collections-service.js';

const NO_CONTENT = 204;
const CREATED = 201;
const NAME_PATTERN = /^[0-9A-Za-z_-]{1,64}$/;
const LOCATION_PATTERN = /^[0-9A-Za-z_-]{1,16}$/;

const locationsSchema = z.array(
  z.object({
    name: z
      .string()
      .regex(LOCATION_PATTERN, 'Use up to 16 letters, numbers, hyphens and underscores.'),
    cidrBlocks: z.array(z.string().min(1)).min(1),
  }),
);

export function createCidrCollectionRoutes(service: CidrCollectionsService) {
  return new Hono()
    .get('/cidr-collections', async (context) =>
      context.json({ cidrCollections: await service.listCollections() }),
    )
    .post(
      '/cidr-collections',
      validate(
        'json',
        z.object({
          name: z
            .string()
            .regex(NAME_PATTERN, 'Use up to 64 letters, numbers, hyphens and underscores.'),
          locations: locationsSchema.default([]),
        }),
      ),
      async (context) => {
        const { name, locations } = context.req.valid('json');
        return context.json(
          { collectionId: await service.createCollection(name, locations) },
          CREATED,
        );
      },
    )
    .put(
      '/cidr-collections/:collectionId/locations',
      validate('json', z.object({ locations: locationsSchema, loaded: locationsSchema })),
      async (context) => {
        await service.saveLocations(context.req.param('collectionId'), context.req.valid('json'));
        return context.body(null, NO_CONTENT);
      },
    )
    .delete('/cidr-collections/:collectionId', async (context) => {
      await service.deleteCollection(context.req.param('collectionId'));
      return context.body(null, NO_CONTENT);
    });
}
