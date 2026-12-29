import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { listServiceRoles } from '../../shared/service-role.js';
import type { VpcAreaRoutes } from '../vpc-context.js';
import {
  flowLogIdSchema,
  nameSchema,
  networkInterfaceIdSchema,
  subnetIdSchema,
  tagsSchema,
  transitGatewayIdSchema,
  vpcIdSchema,
} from '../vpc-ids.js';
import {
  AGGREGATION_INTERVALS,
  createFlowLogs,
  deleteFlowLog,
  FILE_FORMATS,
  isTransitGateway,
  listFlowLogs,
  resourceTypeOf,
  TRAFFIC_TYPES,
} from './flow-logs-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_RESOURCES = 50;
const MAX_LOG_GROUP_NAME_LENGTH = 512;
const MAX_LOG_FORMAT_LENGTH = 2000;

const TRANSIT_GATEWAY_INTERVAL = 60;

// The emulator accepts an attachment of a transit gateway too, but writes no records for it
const resourceIdSchema = z.union(
  [vpcIdSchema, subnetIdSchema, networkInterfaceIdSchema, transitGatewayIdSchema],
  { error: 'Expected the ID of a VPC, a subnet, a network interface or a transit gateway' },
);

const roleSchema = z.union([
  z.strictObject({
    roleArn: z.string().regex(/^arn:aws:iam::\d{12}:role\/\S+$/, 'Expected the ARN of an IAM role'),
  }),
  z.strictObject({
    newRoleName: z
      .string()
      .regex(/^[\w+=,.@-]{1,64}$/, 'Role names use 1 to 64 letters, numbers and + = , . @ _ -'),
  }),
]);

const destinationSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('cloud-watch-logs'),
    logGroupName: z
      .string()
      .max(MAX_LOG_GROUP_NAME_LENGTH)
      .regex(/^[\w./#-]+$/, 'Log group names use letters, numbers and . _ - / #'),
    role: roleSchema,
  }),
  // Strict: a misspelled setting is refused, not ignored
  z.strictObject({
    type: z.literal('s3'),
    bucketArn: z.string().regex(/^arn:aws:s3:::[a-z0-9.-]{3,63}(\/\S*)?$/, {
      error: 'Expected the ARN of an S3 bucket, with a folder or without',
    }),
    fileFormat: z.enum(FILE_FORMATS).default('plain-text'),
    hiveCompatiblePartitions: z.boolean(),
    perHourPartition: z.boolean(),
  }),
]);

const createSchema = z
  .object({
    name: nameSchema.optional(),
    resourceIds: z
      .array(resourceIdSchema)
      .min(1)
      .max(MAX_RESOURCES)
      .refine(
        (ids) => new Set(ids.map(resourceTypeOf)).size === 1,
        'Choose resources of one kind, such as subnets',
      ),
    trafficType: z.enum(TRAFFIC_TYPES).optional(),
    maxAggregationInterval: z.literal(AGGREGATION_INTERVALS),
    destination: destinationSchema,
    logFormat: z.string().min(1).max(MAX_LOG_FORMAT_LENGTH).optional(),
    tags: tagsSchema.default([]),
  })
  .refine(
    ({ resourceIds, trafficType }) =>
      resourceIds.some(isTransitGateway) === (trafficType === undefined),
    {
      path: ['trafficType'],
      message: 'Choose ACCEPT, REJECT or ALL. Leave it out for transit gateways',
    },
  )
  .refine(
    ({ resourceIds, maxAggregationInterval }) =>
      maxAggregationInterval === TRANSIT_GATEWAY_INTERVAL || !resourceIds.some(isTransitGateway),
    {
      path: ['maxAggregationInterval'],
      message: 'Flow logs of transit gateways use 60 seconds',
    },
  );

export const createFlowLogsRoutes: VpcAreaRoutes = (context) =>
  new Hono()
    .get(
      '/',
      validate('query', z.object({ resourceId: resourceIdSchema.optional() })),
      async (request) =>
        request.json({
          flowLogs: await listFlowLogs(context.ec2(), request.req.valid('query').resourceId),
        }),
    )
    .post('/', validate('json', createSchema), async (request) => {
      const flowLogIds = await createFlowLogs(
        context.ec2(),
        context.iam(),
        request.req.valid('json'),
      );
      return request.json({ flowLogIds }, HTTP_CREATED);
    })
    .delete(
      '/:flowLogId',
      validate('param', z.object({ flowLogId: flowLogIdSchema })),
      async (request) => {
        await deleteFlowLog(context.ec2(), request.req.valid('param').flowLogId);
        return request.body(null, HTTP_NO_CONTENT);
      },
    );

/** The roles the create form offers; the shared role field reads /api/<service>/service-roles. */
export const createServiceRolesRoutes: VpcAreaRoutes = (context) =>
  new Hono().get('/', async (request) =>
    request.json({ roles: await listServiceRoles(context.iam()) }),
  );
