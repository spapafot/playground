import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { tagListSchema } from '../security-groups/network-security-helpers.js';
import { createSpotFleetService } from './spot-fleet-service.js';
import { createSpotPricingService } from './spot-pricing-service.js';
import { createSpotRequestsService } from './spot-requests-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
/** Far above what fits in the emulator, low enough to catch a typing mistake. */
const MAX_CAPACITY = 10_000;
/** What EC2 takes in one fleet. */
const MAX_POOLS = 300;
const MAX_HISTORY_DAYS = 90;
const MAX_REQUEST_IDS = 100;
const MAX_REGIONS = 10;
const PRICE_PATTERN = /^\d+(\.\d+)?$/;
const PLATFORMS = ['Linux/UNIX', 'Windows'] as const;
const ALLOCATION_STRATEGIES = [
  'priceCapacityOptimized',
  'capacityOptimized',
  'lowestPrice',
  'diversified',
] as const;

const requestIdSchema = z
  .string()
  .regex(/^s[fi]r-[0-9a-z-]+$/, 'Expected a Spot request ID such as sir-0abc or sfr-0abc');
const fleetIdSchema = z
  .string()
  .regex(/^sfr-[0-9a-f-]+$/, 'Expected a Spot Fleet request ID such as sfr-0abc');
const instanceTypeSchema = z
  .string()
  .regex(/^[a-z0-9-]+\.[a-z0-9-]+$/, 'Expected an instance type such as m5.large');
const requestParam = z.object({ requestId: requestIdSchema });
const fleetParam = z.object({ fleetId: fleetIdSchema });

const cancelSchema = z.object({
  requestIds: z.array(requestIdSchema).min(1).max(MAX_REQUEST_IDS),
  terminateInstances: z.boolean(),
});

/** Only what the user changed: EC2 keeps the rest. */
const targetCapacitySchema = z
  .object({
    targetCapacity: z.number().int().min(0).max(MAX_CAPACITY).optional(),
    terminateExcess: z.boolean().optional(),
  })
  .refine((change) => Object.values(change).some((value) => value !== undefined), {
    message: 'Send at least one setting to change',
  });

const createFleetSchema = z
  .object({
    launchTemplate: z
      .object({
        launchTemplateId: z.string().regex(/^lt-[0-9a-f]+$/),
        version: z.string().regex(/^(\d+|\$Latest|\$Default)$/),
      })
      .optional(),
    launchParameters: z
      .object({
        imageId: z.string().regex(/^ami-[0-9a-f]+$/),
        keyName: z.string().min(1).optional(),
        securityGroupIds: z.array(z.string().regex(/^sg-[0-9a-f]+$/)).min(1),
        ebsOptimized: z.boolean(),
        detailedMonitoring: z.boolean(),
        userData: z.base64().optional(),
      })
      .optional(),
    pools: z
      .array(
        z.object({
          instanceType: instanceTypeSchema.optional(),
          subnetId: z
            .string()
            .regex(/^subnet-[0-9a-f]+$/)
            .optional(),
          weight: z.number().positive().optional(),
        }),
      )
      .min(1)
      .max(MAX_POOLS),
    targetCapacity: z.number().int().min(0).max(MAX_CAPACITY),
    maintain: z.boolean(),
    allocationStrategy: z.enum(ALLOCATION_STRATEGIES),
    iamFleetRole: z.string().startsWith('arn:').optional(),
    validUntil: z.iso.datetime().optional(),
    terminateOnExpiry: z.boolean(),
    maxTotalPrice: z.string().regex(PRICE_PATTERN, 'Expected a price such as 0.5').optional(),
    tags: tagListSchema,
  })
  .refine((input) => Boolean(input.launchTemplate) !== Boolean(input.launchParameters), {
    message: 'Send a launch template or launch parameters',
  })
  .refine((input) => input.launchTemplate || input.pools.every((pool) => pool.instanceType), {
    message: 'Launch parameters need an instance type in every pool',
    path: ['pools'],
  });

const priceHistoryQuery = z.object({
  instanceType: instanceTypeSchema,
  platform: z.enum(PLATFORMS),
  days: z.coerce.number().int().min(1).max(MAX_HISTORY_DAYS),
});

const placementScoreSchema = z.object({
  targetCapacity: z.number().int().min(1).max(MAX_CAPACITY),
  inVcpus: z.boolean(),
  instanceTypes: z.array(instanceTypeSchema).min(1),
  regions: z.array(z.string().min(1)).min(1).max(MAX_REGIONS),
  perZone: z.boolean(),
});

export function createSpotRequestsRoutes(clients: Ec2Context) {
  const requests = createSpotRequestsService(clients.ec2);
  const fleets = createSpotFleetService(clients.ec2, clients.iam);
  const pricing = createSpotPricingService(clients.ec2);

  // The routes with a fixed name come before the one with a parameter.
  return new Hono()
    .get('/', async (context) => context.json({ spotRequests: await requests.listRequests() }))
    .post('/cancel', validate('json', cancelSchema), async (context) => {
      await requests.cancelRequests(context.req.valid('json'));
      return context.body(null, HTTP_NO_CONTENT);
    })
    .get('/fleet-roles', async (context) => context.json({ roles: await fleets.listFleetRoles() }))
    .get('/regions', async (context) => context.json({ regions: await pricing.listRegions() }))
    .get('/price-history', validate('query', priceHistoryQuery), async (context) => {
      const { instanceType, platform, days } = context.req.valid('query');
      return context.json({ prices: await pricing.listPrices(instanceType, platform, days) });
    })
    .post('/placement-scores', validate('json', placementScoreSchema), async (context) =>
      context.json({ scores: await pricing.scorePlacement(context.req.valid('json')) }),
    )
    .post('/fleets', validate('json', createFleetSchema), async (context) =>
      context.json(
        { requestId: await fleets.createFleet(context.req.valid('json')) },
        HTTP_CREATED,
      ),
    )
    .post('/fleets/config', validate('json', createFleetSchema), (context) =>
      context.json({ config: fleets.toRequestConfig(context.req.valid('json')) }),
    )
    .get('/fleets/:fleetId/instances', validate('param', fleetParam), async (context) => {
      const { fleetId } = context.req.valid('param');
      return context.json({ instances: await requests.listFleetInstances(fleetId) });
    })
    .get('/fleets/:fleetId/history', validate('param', fleetParam), async (context) => {
      const { fleetId } = context.req.valid('param');
      return context.json({ events: await requests.listFleetHistory(fleetId) });
    })
    .put(
      '/fleets/:fleetId/target-capacity',
      validate('param', fleetParam),
      validate('json', targetCapacitySchema),
      async (context) => {
        await requests.modifyFleet(context.req.valid('param').fleetId, context.req.valid('json'));
        return context.body(null, HTTP_NO_CONTENT);
      },
    )
    .get('/:requestId', validate('param', requestParam), async (context) => {
      const { requestId } = context.req.valid('param');
      return context.json({ spotRequest: await requests.getRequest(requestId) });
    });
}
