import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { createMarketplaceListingsService } from './marketplace-listings-service.js';
import {
  createReservedInstancesService,
  REGION_SCOPE,
  ZONE_SCOPE,
} from './reserved-instances-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const INSTANCE_TYPE_PATTERN = /^[a-z0-9-]+\.[a-z0-9-]+$/;
const ZONE_PATTERN = /^[a-z]{2}(-[a-z]+)+-\d[a-z]$/;
const ONE_YEAR_SECONDS = 31_536_000;
const THREE_YEARS_SECONDS = 94_608_000;
const MAX_INSTANCES = 1000;
const MAX_TARGETS = 50;
const MAX_TERM_MONTHS = 36;

const reservedInstancesIdSchema = z.uuid('Expected a Reserved Instances ID');
const reservedInstancesIdsSchema = z.array(reservedInstancesIdSchema).min(1);
const offeringIdSchema = z.string().min(1);
const instanceCountSchema = z.number().int().min(1).max(MAX_INSTANCES);
const scopeSchema = z.enum([REGION_SCOPE, ZONE_SCOPE]);
const zoneSchema = z.string().regex(ZONE_PATTERN, 'Expected a zone such as us-east-1a');

const idParam = z.object({ reservedInstancesId: reservedInstancesIdSchema });
const listingParam = z.object({ listingId: z.uuid('Expected a listing ID') });

const offeringsQuery = z.object({
  instanceType: z.string().regex(INSTANCE_TYPE_PATTERN),
  platform: z.string().min(1),
  offeringClass: z.enum(['standard', 'convertible']).optional(),
  offeringType: z.enum(['All Upfront', 'Partial Upfront', 'No Upfront']).optional(),
  termSeconds: z.coerce
    .number()
    .refine((term) => term === ONE_YEAR_SECONDS || term === THREE_YEARS_SECONDS)
    .optional(),
  scope: scopeSchema.default(REGION_SCOPE),
  availabilityZone: zoneSchema.optional(),
});

const purchaseSchema = z.object({
  offeringId: offeringIdSchema,
  instanceCount: instanceCountSchema,
  purchaseTime: z.iso.datetime().optional(),
});

const modifySchema = z.object({
  reservedInstancesIds: reservedInstancesIdsSchema,
  targetConfigurations: z
    .array(
      z
        .object({
          scope: scopeSchema,
          availabilityZone: zoneSchema.optional(),
          instanceCount: instanceCountSchema,
        })
        .refine((target) => (target.scope === ZONE_SCOPE) === Boolean(target.availabilityZone), {
          message: 'Name an Availability Zone for the zonal scope only',
        }),
    )
    .min(1)
    .max(MAX_TARGETS),
});

const exchangeSchema = z.object({
  reservedInstancesIds: reservedInstancesIdsSchema,
  offeringId: offeringIdSchema,
});

const createListingSchema = z.object({
  reservedInstancesId: reservedInstancesIdSchema,
  instanceCount: instanceCountSchema,
  priceSchedules: z
    .array(
      z.object({
        term: z.number().int().min(1).max(MAX_TERM_MONTHS),
        price: z.number().min(0),
      }),
    )
    .min(1)
    .max(MAX_TERM_MONTHS),
});

export function createReservedInstancesRoutes(clients: Ec2Context) {
  const service = createReservedInstancesService(clients.ec2);
  const listings = createMarketplaceListingsService(clients.ec2);
  return new Hono()
    .get('/', async (context) =>
      context.json({ reservedInstances: await service.listReservedInstances() }),
    )
    .post('/', validate('json', purchaseSchema), async (context) =>
      context.json(
        { purchase: await service.purchaseOffering(context.req.valid('json')) },
        HTTP_CREATED,
      ),
    )
    .get('/offerings', validate('query', offeringsQuery), async (context) =>
      context.json({ offerings: await service.findOfferings(context.req.valid('query')) }),
    )
    .get('/offered-instance-types', async (context) =>
      context.json({ instanceTypes: await service.listOfferedInstanceTypes() }),
    )
    .post('/modifications', validate('json', modifySchema), async (context) => {
      const { reservedInstancesIds, targetConfigurations } = context.req.valid('json');
      return context.json(
        {
          modification: await service.modifyReservedInstances(
            reservedInstancesIds,
            targetConfigurations,
          ),
        },
        HTTP_CREATED,
      );
    })
    .post('/exchange-quotes', validate('json', exchangeSchema), async (context) => {
      const { reservedInstancesIds, offeringId } = context.req.valid('json');
      return context.json({ quote: await service.quoteExchange(reservedInstancesIds, offeringId) });
    })
    .post('/exchanges', validate('json', exchangeSchema), async (context) => {
      const { reservedInstancesIds, offeringId } = context.req.valid('json');
      return context.json(
        { exchange: await service.exchangeReservedInstances(reservedInstancesIds, offeringId) },
        HTTP_CREATED,
      );
    })
    .get('/listings', async (context) => context.json({ listings: await listings.listListings() }))
    .post('/listings', validate('json', createListingSchema), async (context) =>
      context.json(
        { listing: await listings.createListing(context.req.valid('json')) },
        HTTP_CREATED,
      ),
    )
    .delete('/listings/:listingId', validate('param', listingParam), async (context) => {
      await listings.cancelListing(context.req.valid('param').listingId);
      return context.body(null, HTTP_NO_CONTENT);
    })
    .post('/:reservedInstancesId/renew', validate('param', idParam), async (context) =>
      context.json(
        {
          purchase: await service.renewReservedInstances(
            context.req.valid('param').reservedInstancesId,
          ),
        },
        HTTP_CREATED,
      ),
    )
    .delete('/:reservedInstancesId', validate('param', idParam), async (context) => {
      await service.deleteQueuedPurchase(context.req.valid('param').reservedInstancesId);
      return context.body(null, HTTP_NO_CONTENT);
    });
}
