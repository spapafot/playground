import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { RdsAreaRoutes } from '../rds-context.js';
import { SERVED_ENGINES } from '../shared/rds-dtos.js';
import {
  cancelCapacityReservation,
  createCapacityReservation,
  getCapacityReservation,
  listCapacityReservations,
  modifyCapacityReservation,
} from './capacity-reservations-service.js';
import {
  getReservedInstance,
  listReservedInstances,
  listReservedOfferings,
  listReservedProducts,
  purchaseReservedInstance,
} from './reserved-instances-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_NAME_LENGTH = 63;
const MAX_RESERVED_ID_LENGTH = 255;
const MAX_PRODUCT_LENGTH = 100;
const MAX_OFFERING_ID_LENGTH = 255;
const MAX_ZONES = 10;

const RESERVED_INSTANCE_ID = /^[A-Za-z](?:-?[A-Za-z0-9])*$/;
const RESERVATION_NAME = /^(?!dbcr-)[a-z](?:-?[a-z0-9])*$/;
const INSTANCE_CLASS = /^db\.[0-9a-z]+\.[0-9a-z]+$/;
const ZONE_NAME = /^[a-z0-9-]+$/;

const count = z.number().int().min(1);
const dateTime = z.iso.datetime({ offset: true });
const tags = z
  .array(
    z.object({
      key: z.string().min(1).max(MAX_TAG_KEY_LENGTH),
      value: z.string().max(MAX_TAG_VALUE_LENGTH),
    }),
  )
  .max(MAX_TAGS)
  .default([]);

const offeringsQuerySchema = z.object({ product: z.string().min(1).max(MAX_PRODUCT_LENGTH) });

const purchaseSchema = z.object({
  // Shaped like a UUID, but most of them are not valid ones
  offeringId: z.string().min(1).max(MAX_OFFERING_ID_LENGTH),
  reservedInstanceId: z
    .string()
    .max(MAX_RESERVED_ID_LENGTH)
    .regex(RESERVED_INSTANCE_ID, 'Not a valid reservation ID')
    .optional(),
  instanceCount: count,
});

const createCapacitySchema = z.object({
  name: z
    .string()
    .max(MAX_NAME_LENGTH)
    .regex(RESERVATION_NAME, 'Not a valid capacity reservation name'),
  engine: z.enum(SERVED_ENGINES),
  instanceClass: z.string().regex(INSTANCE_CLASS, 'Expected a DB instance class'),
  capacityPerZone: count,
  availabilityZones: z
    .array(z.string().regex(ZONE_NAME, 'Expected an Availability Zone name'))
    .min(1)
    .max(MAX_ZONES),
  endDate: dateTime.optional(),
  tags,
});

const modifyCapacitySchema = z
  .object({ capacityPerZone: count.optional(), endDate: dateTime.nullable().optional() })
  .refine((change) => change.capacityPerZone !== undefined || change.endDate !== undefined, {
    message: 'Nothing to modify',
  });

export const createReservationsRoutes: RdsAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/reserved-instances', async (c) =>
    c.json({ reservedInstances: await listReservedInstances(context) }),
  );

  routes.post('/reserved-instances', validate('json', purchaseSchema), async (c) =>
    c.json(
      { reservedInstance: await purchaseReservedInstance(context, c.req.valid('json')) },
      HTTP_CREATED,
    ),
  );

  routes.get('/reserved-instances/:id', async (c) =>
    c.json({ reservedInstance: await getReservedInstance(context, c.req.param('id')) }),
  );

  routes.get('/reserved-offerings/products', async (c) =>
    c.json({ products: await listReservedProducts(context) }),
  );

  routes.get('/reserved-offerings', validate('query', offeringsQuerySchema), async (c) =>
    c.json({ offerings: await listReservedOfferings(context, c.req.valid('query').product) }),
  );

  routes.get('/capacity-reservations', async (c) =>
    c.json({ capacityReservations: await listCapacityReservations(context) }),
  );

  routes.post('/capacity-reservations', validate('json', createCapacitySchema), async (c) =>
    c.json(
      { capacityReservation: await createCapacityReservation(context, c.req.valid('json')) },
      HTTP_CREATED,
    ),
  );

  routes.get('/capacity-reservations/:id', async (c) =>
    c.json({ capacityReservation: await getCapacityReservation(context, c.req.param('id')) }),
  );

  routes.patch('/capacity-reservations/:id', validate('json', modifyCapacitySchema), async (c) =>
    c.json({
      capacityReservation: await modifyCapacityReservation(
        context,
        c.req.param('id'),
        c.req.valid('json'),
      ),
    }),
  );

  routes.post('/capacity-reservations/:id/cancel', async (c) => {
    await cancelCapacityReservation(context, c.req.param('id'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  return routes;
};
