import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { coreCountSchema, threadsPerCoreSchema } from '../launch-templates/launch-settings.js';
import {
  BANDWIDTH_WEIGHTINGS,
  CAPACITY_RESERVATION_PREFERENCES,
  CPU_CREDITS,
  createInstanceSettingsService,
  HOSTNAME_TYPES,
  MAINTENANCE_SETTINGS,
  PLACEMENT_AFFINITIES,
  PLACEMENT_TENANCIES,
} from './instance-settings-service.js';

const INSTANCE_ID_PATTERN = /^i-[0-9a-f]+$/;
const HOST_ID_PATTERN = /^h-[0-9a-f]+$/;
const CAPACITY_RESERVATION_ID_PATTERN = /^cr-[0-9a-f]+$/;
const MAX_PLACEMENT_GROUP_NAME_LENGTH = 255;
// EC2 limit: a partition placement group has up to seven partitions per zone
const MAX_PARTITION_NUMBER = 7;

const instanceParam = z.object({
  instanceId: z.string().regex(INSTANCE_ID_PATTERN, 'Expected an instance ID such as i-0123abcd'),
});
const enabledSchema = z.object({ enabled: z.boolean() });
const cpuCreditsSchema = z.object({ cpuCredits: z.enum(CPU_CREDITS) });
const maintenanceOptionsSchema = z
  .object({
    autoRecovery: z.enum(MAINTENANCE_SETTINGS).optional(),
    rebootMigration: z.enum(MAINTENANCE_SETTINGS).optional(),
  })
  .refine((options) => options.autoRecovery || options.rebootMigration, {
    message: 'Send autoRecovery, rebootMigration or both',
  });
const placementSchema = z
  .object({
    tenancy: z.enum(PLACEMENT_TENANCIES).optional(),
    placementGroupName: z.string().min(1).max(MAX_PLACEMENT_GROUP_NAME_LENGTH).nullish(),
    partitionNumber: z.number().int().min(1).max(MAX_PARTITION_NUMBER).optional(),
    hostId: z.string().regex(HOST_ID_PATTERN, 'Expected a Dedicated Host ID').optional(),
    affinity: z.enum(PLACEMENT_AFFINITIES).optional(),
  })
  .refine((placement) => !placement.hostId || placement.tenancy === 'host', {
    message: 'A Dedicated Host needs the tenancy "host"',
    path: ['hostId'],
  });
const capacityReservationSchema = z.union([
  z.object({ preference: z.enum(CAPACITY_RESERVATION_PREFERENCES) }).strict(),
  z
    .object({
      capacityReservationId: z
        .string()
        .regex(CAPACITY_RESERVATION_ID_PATTERN, 'Expected a Capacity Reservation ID'),
    })
    .strict(),
]);
const cpuOptionsSchema = z.object({
  coreCount: coreCountSchema,
  threadsPerCore: threadsPerCoreSchema,
});
const hostnameOptionsSchema = z.object({
  hostnameType: z.enum(HOSTNAME_TYPES).optional(),
  resourceNameDnsARecord: z.boolean().optional(),
  resourceNameDnsAaaaRecord: z.boolean().optional(),
});
const bandwidthSchema = z.object({ bandwidthWeighting: z.enum(BANDWIDTH_WEIGHTINGS) });
/** The settings behind the instance Actions menu; mounted next to the instance routes. */
export function createInstanceSettingsRoutes(clients: Pick<Ec2Context, 'ec2'>) {
  const service = createInstanceSettingsService(clients.ec2);
  return new Hono()
    .put(
      '/:instanceId/stop-protection',
      validate('param', instanceParam),
      validate('json', enabledSchema),
      async (context) => {
        await service.setStopProtection(
          context.req.valid('param').instanceId,
          context.req.valid('json').enabled,
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:instanceId/credit-specification',
      validate('param', instanceParam),
      validate('json', cpuCreditsSchema),
      async (context) => {
        await service.setCpuCredits(
          context.req.valid('param').instanceId,
          context.req.valid('json').cpuCredits,
        );
        return context.body(null, 204);
      },
    )
    .get('/:instanceId/password-data', validate('param', instanceParam), async (context) =>
      context.json({
        passwordData: await service.getPasswordData(context.req.valid('param').instanceId),
      }),
    )
    .put(
      '/:instanceId/maintenance-options',
      validate('param', instanceParam),
      validate('json', maintenanceOptionsSchema),
      async (context) => {
        await service.setMaintenanceOptions(
          context.req.valid('param').instanceId,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:instanceId/placement',
      validate('param', instanceParam),
      validate('json', placementSchema),
      async (context) => {
        await service.setPlacement(
          context.req.valid('param').instanceId,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:instanceId/capacity-reservation',
      validate('param', instanceParam),
      validate('json', capacityReservationSchema),
      async (context) => {
        await service.setCapacityReservation(
          context.req.valid('param').instanceId,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:instanceId/cpu-options',
      validate('param', instanceParam),
      validate('json', cpuOptionsSchema),
      async (context) => {
        await service.setCpuOptions(
          context.req.valid('param').instanceId,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:instanceId/hostname-options',
      validate('param', instanceParam),
      validate('json', hostnameOptionsSchema),
      async (context) => {
        await service.setHostnameOptions(
          context.req.valid('param').instanceId,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:instanceId/bandwidth',
      validate('param', instanceParam),
      validate('json', bandwidthSchema),
      async (context) => {
        await service.setBandwidthWeighting(
          context.req.valid('param').instanceId,
          context.req.valid('json').bandwidthWeighting,
        );
        return context.body(null, 204);
      },
    );
}
