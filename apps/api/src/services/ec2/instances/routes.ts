import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../../shared/metrics-query.js';
import type { Ec2Context } from '../ec2-context.js';
import { getInstanceMetrics } from './instance-metrics.js';
import { listVolumeMetrics } from './volume-metrics.js';
import { createInstanceSettingsRoutes } from './instance-settings-routes.js';
import { createInstancesService, type InstancesServiceOptions } from './instances-service.js';

const INSTANCE_ID_PATTERN = /^i-[0-9a-f]+$/;
const SECURITY_GROUP_ID_PATTERN = /^sg-[0-9a-f]+$/;
/** Family, a dot, then the size: t3.micro, m7i-flex.large, u-6tb1.112xlarge. */
const INSTANCE_TYPE_PATTERN = /^[a-z0-9-]+\.[a-z0-9-]+$/;
// EC2 limits: 16 KB of user data before encoding, hop limit 1-64, 1000 IDs per state call
const MAX_USER_DATA_BYTES = 16 * 1024;
const MIN_HOP_LIMIT = 1;
const MAX_HOP_LIMIT = 64;
const MAX_INSTANCE_IDS = 1000;
const MAX_INSTANCE_TYPE_LENGTH = 64;

const instanceIdSchema = z
  .string()
  .regex(INSTANCE_ID_PATTERN, 'Expected an instance ID such as i-0123abcd');
const instanceParam = z.object({ instanceId: instanceIdSchema });
const instanceIdsSchema = z.object({
  instanceIds: z.array(instanceIdSchema).min(1).max(MAX_INSTANCE_IDS),
});
const enabledSchema = z.object({ enabled: z.boolean() });
const userDataSchema = z.object({
  userData: z
    .string()
    .refine(
      (text) => Buffer.byteLength(text) <= MAX_USER_DATA_BYTES,
      'User data is limited to 16 KB',
    ),
  /** The user data that the page showed, as the API answered it. */
  loaded: z.object({ userData: z.string(), isBinary: z.boolean() }),
});
const instanceTypeSchema = z.object({
  instanceType: z
    .string()
    .max(MAX_INSTANCE_TYPE_LENGTH)
    .regex(INSTANCE_TYPE_PATTERN, 'Expected an instance type such as t3.micro'),
});
const shutdownBehaviorSchema = z.object({ behavior: z.enum(['stop', 'terminate']) });
const securityGroupsSchema = z.object({
  groupIds: z
    .array(z.string().regex(SECURITY_GROUP_ID_PATTERN, 'Expected a security group ID'))
    .min(1, 'Choose at least one security group'),
  /** The groups that the page showed. */
  loadedGroupIds: z.array(z.string()),
});
const switchSchema = z.enum(['enabled', 'disabled']);
const metadataOptionsSchema = z
  .object({
    httpEndpoint: switchSchema,
    httpTokens: z.enum(['optional', 'required']),
    httpPutResponseHopLimit: z.number().int().min(MIN_HOP_LIMIT).max(MAX_HOP_LIMIT),
    httpProtocolIpv6: switchSchema,
    instanceMetadataTags: switchSchema,
  })
  .partial();
const iamInstanceProfileSchema = z.object({
  instanceProfileArn: z.string().startsWith('arn:', 'Expected an instance profile ARN').nullable(),
});

/**
 * Instances: the list and details, state changes, the attribute modals, the troubleshooting
 * views and the Monitoring tab's metrics. Static paths come before /:instanceId.
 */
export function createInstancesRoutes(clients: Ec2Context, options?: InstancesServiceOptions) {
  const service = createInstancesService(clients, options);
  return new Hono()
    .route('/', createInstanceSettingsRoutes(clients))
    .get('/', async (context) => context.json({ instances: await service.listInstances() }))
    .get('/instance-profiles', async (context) =>
      context.json({ instanceProfiles: await service.listInstanceProfiles() }),
    )
    .post('/start', validate('json', instanceIdsSchema), async (context) => {
      await service.startInstances(context.req.valid('json').instanceIds);
      return context.body(null, 204);
    })
    .post('/stop', validate('json', instanceIdsSchema), async (context) => {
      await service.stopInstances(context.req.valid('json').instanceIds);
      return context.body(null, 204);
    })
    .post('/hibernate', validate('json', instanceIdsSchema), async (context) => {
      await service.stopInstances(context.req.valid('json').instanceIds, true);
      return context.body(null, 204);
    })
    .post('/reboot', validate('json', instanceIdsSchema), async (context) => {
      await service.rebootInstances(context.req.valid('json').instanceIds);
      return context.body(null, 204);
    })
    .post('/terminate', validate('json', instanceIdsSchema), async (context) => {
      await service.terminateInstances(context.req.valid('json').instanceIds);
      return context.body(null, 204);
    })
    .get('/:instanceId', validate('param', instanceParam), async (context) =>
      context.json({ instance: await service.getInstance(context.req.valid('param').instanceId) }),
    )
    .get('/:instanceId/user-data', validate('param', instanceParam), async (context) =>
      context.json(await service.getUserData(context.req.valid('param').instanceId)),
    )
    .put(
      '/:instanceId/user-data',
      validate('param', instanceParam),
      validate('json', userDataSchema),
      async (context) => {
        const { userData, loaded } = context.req.valid('json');
        await service.setUserData(context.req.valid('param').instanceId, userData, loaded);
        return context.body(null, 204);
      },
    )
    .put(
      '/:instanceId/instance-type',
      validate('param', instanceParam),
      validate('json', instanceTypeSchema),
      async (context) => {
        await service.setInstanceType(
          context.req.valid('param').instanceId,
          context.req.valid('json').instanceType,
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:instanceId/termination-protection',
      validate('param', instanceParam),
      validate('json', enabledSchema),
      async (context) => {
        await service.setTerminationProtection(
          context.req.valid('param').instanceId,
          context.req.valid('json').enabled,
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:instanceId/shutdown-behavior',
      validate('param', instanceParam),
      validate('json', shutdownBehaviorSchema),
      async (context) => {
        await service.setShutdownBehavior(
          context.req.valid('param').instanceId,
          context.req.valid('json').behavior,
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:instanceId/source-dest-check',
      validate('param', instanceParam),
      validate('json', enabledSchema),
      async (context) => {
        await service.setSourceDestCheck(
          context.req.valid('param').instanceId,
          context.req.valid('json').enabled,
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:instanceId/security-groups',
      validate('param', instanceParam),
      validate('json', securityGroupsSchema),
      async (context) => {
        const { groupIds, loadedGroupIds } = context.req.valid('json');
        await service.setSecurityGroups(
          context.req.valid('param').instanceId,
          groupIds,
          loadedGroupIds,
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:instanceId/metadata-options',
      validate('param', instanceParam),
      validate('json', metadataOptionsSchema),
      async (context) => {
        await service.setMetadataOptions(
          context.req.valid('param').instanceId,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:instanceId/monitoring',
      validate('param', instanceParam),
      validate('json', enabledSchema),
      async (context) => {
        await service.setDetailedMonitoring(
          context.req.valid('param').instanceId,
          context.req.valid('json').enabled,
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:instanceId/iam-instance-profile',
      validate('param', instanceParam),
      validate('json', iamInstanceProfileSchema),
      async (context) => {
        await service.setIamInstanceProfile(
          context.req.valid('param').instanceId,
          context.req.valid('json').instanceProfileArn,
        );
        return context.body(null, 204);
      },
    )
    .get('/:instanceId/console-output', validate('param', instanceParam), async (context) =>
      context.json({
        consoleOutput: await service.getConsoleOutput(context.req.valid('param').instanceId),
      }),
    )
    .get('/:instanceId/screenshot', validate('param', instanceParam), async (context) =>
      context.json({
        screenshot: {
          imageData: await service.getScreenshot(context.req.valid('param').instanceId),
        },
      }),
    )
    .get('/:instanceId/security-group-rules', validate('param', instanceParam), async (context) =>
      context.json({
        securityGroupRules: await service.listSecurityGroupRules(
          context.req.valid('param').instanceId,
        ),
      }),
    )
    .get('/:instanceId/block-devices', validate('param', instanceParam), async (context) =>
      context.json({
        blockDevices: await service.listBlockDevices(context.req.valid('param').instanceId),
      }),
    )
    .get(
      '/:instanceId/metrics',
      validate('param', instanceParam),
      validate('query', metricsQuerySchema),
      async (context) =>
        context.json({
          metrics: await getInstanceMetrics(
            clients.cloudWatch(),
            context.req.valid('param').instanceId,
            toMetricWindow(context.req.valid('query')),
          ),
        }),
    )
    .get(
      '/:instanceId/volume-metrics',
      validate('param', instanceParam),
      validate('query', metricsQuerySchema),
      async (context) => {
        const devices = await service.listBlockDevices(context.req.valid('param').instanceId);
        return context.json({
          volumeMetrics: await listVolumeMetrics(
            clients.cloudWatch(),
            devices.flatMap((device) => device.volumeId ?? []),
            toMetricWindow(context.req.valid('query')),
          ),
        });
      },
    );
}
