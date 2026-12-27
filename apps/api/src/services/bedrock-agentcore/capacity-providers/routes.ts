import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import {
  createCapacityProvider,
  deleteCapacityProvider,
  getCapacityProvider,
  listAttachedAgentVersions,
  listCapacityProviders,
  MONITORING_LEVELS,
  OPERATING_SYSTEMS,
  RESERVATION_PREFERENCES,
  updateCapacityProvider,
  VOLUME_TYPES,
} from './capacity-providers-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_DESCRIPTION_LENGTH = 4096;
const MAX_INSTANCE_TYPES = 30;
const MAX_NETWORK_IDS = 16;
const MAX_VOLUMES = 5;
const MAX_VOLUME_GIB = 65_536;
const MIN_LIFECYCLE_SECONDS = 60;
const MAX_LIFECYCLE_SECONDS = 1_209_600;
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const VOLUME_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/;
const MIN_IOPS = 100;
const MAX_IOPS = 256_000;
const MIN_THROUGHPUT = 125;
const MAX_THROUGHPUT = 2000;
const MAX_KEY_PAIR_NAME_LENGTH = 255;
const MAX_OTHER_LAUNCH_ENTRIES = 5;
const KMS_KEY_ARN_PATTERN = /^arn:aws(-[^:]+)?:kms:[a-z0-9-]+:[0-9]{12}:key\/[a-f0-9-]{36}$/;
const SNAPSHOT_ID_PATTERN = /^snap-[a-f0-9]{8,17}$/;
const RESERVATION_ID_PATTERN = /^cr-[0-9a-z]+$/;
const RESOURCE_GROUP_ARN_PATTERN =
  /^arn:aws(-[^:]+)?:resource-groups:[a-z0-9-]+:[0-9]{12}:group\/[a-zA-Z0-9_-]+$/;
const INSTANCE_PROFILE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::[0-9]{12}:instance-profile\/.+$/;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::([0-9]{12})?:role\/.+$/;

/** The service refuses an empty description, also to remove one. */
const descriptionSchema = z.string().min(1).max(MAX_DESCRIPTION_LENGTH);
const networkIdsSchema = z.array(z.string().min(1)).min(1).max(MAX_NETWORK_IDS);
const gibSchema = z.number().int().min(1).max(MAX_VOLUME_GIB);
const lifecycleSecondsSchema = z
  .number()
  .int()
  .min(MIN_LIFECYCLE_SECONDS)
  .max(MAX_LIFECYCLE_SECONDS)
  .optional();

const volumeSettingsSchema = z.object({
  volumeType: z.enum(VOLUME_TYPES).optional(),
  iops: z.number().int().min(MIN_IOPS).max(MAX_IOPS).optional(),
  throughput: z.number().int().min(MIN_THROUGHPUT).max(MAX_THROUGHPUT).optional(),
  encrypted: z.boolean().optional(),
  kmsKeyArn: z.string().regex(KMS_KEY_ARN_PATTERN, 'Expected the ARN of a KMS key').optional(),
});

const volumeSchema = volumeSettingsSchema.extend({
  name: z
    .string()
    .regex(VOLUME_NAME_PATTERN, 'Start with a letter; use up to 48 letters, numbers, _ and -'),
  sizeGiB: gibSchema,
  volumeType: z.enum(VOLUME_TYPES).default('gp3'),
  snapshotId: z.string().regex(SNAPSHOT_ID_PATTERN, 'Expected a snapshot ID').optional(),
});

/** As the GET route answers them. The service checks their values. */
const otherLaunchSettingsSchema = z
  .object({
    ephemeralVolumes: z
      .array(
        z
          .object({
            deviceName: z.string(),
            virtualName: z.string(),
            ebs: volumeSettingsSchema
              .pick({ volumeType: true, encrypted: true })
              .extend({
                iops: z.number(),
                throughput: z.number(),
                kmsKeyId: z.string(),
                snapshotId: z.string(),
                volumeSize: z.number(),
                volumeInitializationRate: z.number(),
                ebsCardIndex: z.number(),
              })
              .partial(),
          })
          .partial(),
      )
      .max(MAX_OTHER_LAUNCH_ENTRIES),
    licenseSpecifications: z
      .array(z.object({ licenseConfigurationArn: z.string() }))
      .max(MAX_OTHER_LAUNCH_ENTRIES),
    propagatedTags: z.record(z.string(), z.string()),
    cpuOptions: z.object({ nestedVirtualization: z.enum(['ENABLED', 'DISABLED']).optional() }),
  })
  .partial();

const createSchema = z.object({
  name: z.string().regex(NAME_PATTERN, 'Start with a letter; use up to 48 letters, numbers and _'),
  description: descriptionSchema.optional(),
  operatorRoleArn: z.string().regex(ROLE_ARN_PATTERN, 'Expected an IAM role ARN'),
  operatingSystem: z.enum(OPERATING_SYSTEMS),
  instanceTypes: z.array(z.string().min(1)).min(1).max(MAX_INSTANCE_TYPES),
  subnetIds: networkIdsSchema,
  securityGroupIds: networkIdsSchema,
  monitoring: z.enum(MONITORING_LEVELS).optional(),
  keyPairName: z.string().min(1).max(MAX_KEY_PAIR_NAME_LENGTH).optional(),
  instanceProfileArn: z
    .string()
    .regex(INSTANCE_PROFILE_ARN_PATTERN, 'Expected the ARN of an instance profile')
    .optional(),
  capacityReservation: z
    .object({
      preference: z.enum(RESERVATION_PREFERENCES),
      id: z.string().regex(RESERVATION_ID_PATTERN, 'Expected a Capacity Reservation ID'),
      resourceGroupArn: z
        .string()
        .regex(RESOURCE_GROUP_ARN_PATTERN, 'Expected the ARN of a resource group'),
    })
    .partial()
    .optional(),
  rootVolume: volumeSettingsSchema.extend({ freeSpaceGiB: gibSchema.optional() }).optional(),
  volumes: z
    .array(volumeSchema)
    .max(MAX_VOLUMES)
    // The service takes two volumes of one name, but an agent mounts a volume by its name
    .refine((volumes) => new Set(volumes.map(({ name }) => name)).size === volumes.length, {
      message: 'Volume names must be unique',
    })
    .default([]),
  idleInstanceTimeoutSeconds: lifecycleSecondsSchema,
  maxLifetimeSeconds: lifecycleSecondsSchema,
  otherLaunchSettings: otherLaunchSettingsSchema.optional(),
});

const updateSchema = z.object({
  description: descriptionSchema,
  loaded: z.object({ description: z.string().nullable() }).optional(),
});

/** Capacity providers, and the agent versions that run on one. */
export const createCapacityProviderRoutes: AgentCoreAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/capacity-providers', async (c) =>
    c.json({ capacityProviders: await listCapacityProviders(context) }),
  );
  routes.post('/capacity-providers', validate('json', createSchema), async (c) => {
    const capacityProvider = await createCapacityProvider(context, c.req.valid('json'));
    return c.json({ capacityProvider }, HTTP_CREATED);
  });
  routes.get('/capacity-providers/:id', async (c) =>
    c.json({ capacityProvider: await getCapacityProvider(context, c.req.param('id')) }),
  );
  routes.patch('/capacity-providers/:id', validate('json', updateSchema), async (c) => {
    const { id } = c.req.param();
    const capacityProvider = await updateCapacityProvider(context, id, c.req.valid('json'));
    return c.json({ capacityProvider });
  });
  routes.delete('/capacity-providers/:id', async (c) => {
    await deleteCapacityProvider(context, c.req.param('id'));
    return c.body(null, HTTP_NO_CONTENT);
  });
  routes.get('/capacity-providers/:id/agent-versions', async (c) =>
    c.json({ agentVersions: await listAttachedAgentVersions(context, c.req.param('id')) }),
  );

  return routes;
};
