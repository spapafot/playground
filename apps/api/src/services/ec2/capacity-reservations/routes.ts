import { CapacityReservationInstancePlatform } from '@aws-sdk/client-ec2';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { tagListSchema } from '../security-groups/network-security-helpers.js';
import { createCapacityBlocksService } from './capacity-blocks-service.js';
import { createCapacityReservationsService } from './capacity-reservations-service.js';

const RESERVATION_ID_PATTERN = /^cr-[0-9a-f]+$/;
const QUOTE_ID_PATTERN = /^crcq-[0-9a-f]+$/;
const INSTANCE_TYPE_PATTERN = /^[a-z0-9-]+\.[a-z0-9-]+$/;
const ZONE_PATTERN = /^[a-z0-9-]+$/;
// EC2 limits
const MAX_INSTANCE_COUNT = 1000;
const MIN_COMMITMENT_DAYS = 14;
const MAX_BLOCK_INSTANCE_COUNT = 64;
const HOURS_PER_DAY = 24;
const MAX_BLOCK_DURATION_HOURS = 182 * HOURS_PER_DAY;
const MAX_OFFERING_ID_LENGTH = 1024;

const reservationIdSchema = z
  .string()
  .regex(RESERVATION_ID_PATTERN, 'Expected a Capacity Reservation ID such as cr-0abc');
const reservationParam = z.object({ capacityReservationId: reservationIdSchema });
const instanceTypeSchema = z.string().regex(INSTANCE_TYPE_PATTERN, 'Expected an instance type');
const platformSchema = z.enum(CapacityReservationInstancePlatform);
const instanceCountSchema = z.number().int().min(1);
const matchCriteriaSchema = z.enum(['open', 'targeted']);
const dateSchema = z.iso.datetime({ offset: true });

const createSchema = z
  .object({
    instanceType: instanceTypeSchema,
    platform: platformSchema,
    availabilityZone: z.string().regex(ZONE_PATTERN),
    tenancy: z.enum(['default', 'dedicated']),
    instanceCount: instanceCountSchema.max(MAX_INSTANCE_COUNT),
    instanceMatchCriteria: matchCriteriaSchema,
    startDate: dateSchema.optional(),
    commitmentDays: z.number().int().min(MIN_COMMITMENT_DAYS).optional(),
    endDate: dateSchema.optional(),
    tags: tagListSchema,
  })
  .refine((input) => Boolean(input.startDate) === Boolean(input.commitmentDays), {
    message: 'A start date and a commitment need each other',
    path: ['commitmentDays'],
  });

/** EC2 limits how much one request changes the size, so a reservation can grow past the maximum. */
const modifySchema = z
  .object({
    instanceCount: instanceCountSchema.optional(),
    endDate: dateSchema.nullable().optional(),
    instanceMatchCriteria: matchCriteriaSchema.optional(),
  })
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    message: 'Send at least one change',
  });

const splitSchema = z.object({ instanceCount: instanceCountSchema, tags: tagListSchema });
const moveSchema = z.object({
  destinationId: reservationIdSchema,
  instanceCount: instanceCountSchema,
});
const interruptibleSchema = z.object({
  instanceCount: z.number().int().min(0).max(MAX_INSTANCE_COUNT),
});
const cancelSchema = z.object({ quoteId: z.string().regex(QUOTE_ID_PATTERN).optional() });

const offeringsQuery = z.object({
  instanceType: instanceTypeSchema,
  instanceCount: z.coerce.number().int().min(1).max(MAX_BLOCK_INSTANCE_COUNT),
  durationHours: z.coerce
    .number()
    .int()
    .min(HOURS_PER_DAY)
    .max(MAX_BLOCK_DURATION_HOURS)
    .multipleOf(HOURS_PER_DAY),
  earliestStartDate: dateSchema.optional(),
  latestEndDate: dateSchema.optional(),
});
const purchaseSchema = z.object({
  offeringId: z.string().min(1).max(MAX_OFFERING_ID_LENGTH),
  platform: platformSchema,
  tags: tagListSchema,
});

export function createCapacityReservationsRoutes(clients: Ec2Context) {
  const service = createCapacityReservationsService(clients.ec2);
  const blocks = createCapacityBlocksService(clients.ec2);
  return new Hono()
    .get('/', async (context) =>
      context.json({ capacityReservations: await service.listCapacityReservations() }),
    )
    .post('/', validate('json', createSchema), async (context) =>
      context.json(
        {
          capacityReservation: await service.createCapacityReservation(context.req.valid('json')),
        },
        201,
      ),
    )
    .get('/capacity-block-offerings', validate('query', offeringsQuery), async (context) =>
      context.json({ offerings: await blocks.findOfferings(context.req.valid('query')) }),
    )
    .post('/capacity-blocks', validate('json', purchaseSchema), async (context) =>
      context.json(
        { capacityReservation: await blocks.purchaseCapacityBlock(context.req.valid('json')) },
        201,
      ),
    )
    .get('/:capacityReservationId', validate('param', reservationParam), async (context) =>
      context.json({
        capacityReservation: await service.getCapacityReservation(
          context.req.valid('param').capacityReservationId,
        ),
      }),
    )
    .patch(
      '/:capacityReservationId',
      validate('param', reservationParam),
      validate('json', modifySchema),
      async (context) => {
        await service.modifyCapacityReservation(
          context.req.valid('param').capacityReservationId,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .post(
      '/:capacityReservationId/split',
      validate('param', reservationParam),
      validate('json', splitSchema),
      async (context) =>
        context.json(
          {
            capacityReservation: await service.splitCapacityReservation(
              context.req.valid('param').capacityReservationId,
              context.req.valid('json'),
            ),
          },
          201,
        ),
    )
    .post(
      '/:capacityReservationId/move',
      validate('param', reservationParam),
      validate('json', moveSchema),
      async (context) => {
        await service.moveCapacity(
          context.req.valid('param').capacityReservationId,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:capacityReservationId/interruptible-capacity',
      validate('param', reservationParam),
      validate('json', interruptibleSchema),
      async (context) => {
        await service.setInterruptibleCapacity(
          context.req.valid('param').capacityReservationId,
          context.req.valid('json').instanceCount,
        );
        return context.body(null, 204);
      },
    )
    .post(
      '/:capacityReservationId/cancellation-quote',
      validate('param', reservationParam),
      async (context) =>
        context.json(
          {
            quote: await service.createCancellationQuote(
              context.req.valid('param').capacityReservationId,
            ),
          },
          201,
        ),
    )
    .post(
      '/:capacityReservationId/cancel',
      validate('param', reservationParam),
      validate('json', cancelSchema),
      async (context) => {
        await service.cancelCapacityReservation(
          context.req.valid('param').capacityReservationId,
          context.req.valid('json').quoteId,
        );
        return context.body(null, 204);
      },
    );
}
