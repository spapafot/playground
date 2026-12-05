import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import {
  instanceIdSchema,
  internetGatewayIdSchema,
  ipv4CidrSchema,
  natGatewayIdSchema,
  networkInterfaceIdSchema,
  routeTableIdSchema,
  subnetIdSchema,
  tagsSchema,
  vpcIdSchema,
} from '../vpc-ids.js';
import { listRouteTargets } from './route-targets-service.js';
import {
  createRouteTable,
  deleteRouteTable,
  destinationKey,
  getRouteTable,
  listRouteTableSummaries,
  saveRoutes,
  saveSubnetAssociations,
  setMainRouteTable,
} from './route-tables-service.js';

const MAX_NAME_LENGTH = 256;
// EC2's default quota: 50 routes per route table, 200 subnets per VPC
const MAX_ROUTES = 50;
const MAX_SUBNETS = 200;

// Loose on purpose: the emulator checks the address, this keeps out text that is not a block
const IPV6_CIDR = /^[0-9a-fA-F:]*:[0-9a-fA-F:]*\/(\d|[1-9]\d|1[01]\d|12[0-8])$/;

const routeTableParam = z.object({ routeTableId: routeTableIdSchema });
const vpcQuery = z.object({ vpcId: vpcIdSchema.optional() });

const createSchema = z.object({
  vpcId: vpcIdSchema,
  name: z.string().max(MAX_NAME_LENGTH).optional(),
  tags: tagsSchema.default([]),
});

const TARGET_ID_SCHEMAS = {
  'internet-gateway': internetGatewayIdSchema,
  'nat-gateway': natGatewayIdSchema,
  'network-interface': networkInterfaceIdSchema,
  instance: instanceIdSchema,
} as const;

const routeSchema = z
  .object({
    destination: z
      .string()
      .trim()
      .refine((value) => ipv4CidrSchema.safeParse(value).success || IPV6_CIDR.test(value), {
        message: 'Expected an IPv4 or IPv6 CIDR block such as 0.0.0.0/0',
      }),
    targetType: z.enum(['internet-gateway', 'nat-gateway', 'network-interface', 'instance']),
    targetId: z.string(),
  })
  .refine((route) => TARGET_ID_SCHEMAS[route.targetType].safeParse(route.targetId).success, {
    message: 'The target ID does not match the target type',
    path: ['targetId'],
  });

const saveRoutesSchema = z.object({
  routes: z
    .array(routeSchema)
    .max(MAX_ROUTES)
    .refine(
      (routes) =>
        new Set(routes.map((route) => destinationKey(route.destination))).size === routes.length,
      { message: 'Each destination can have only one route' },
    ),
});

const associationsSchema = z.object({
  subnetIds: z
    .array(subnetIdSchema)
    .max(MAX_SUBNETS)
    .refine((subnetIds) => new Set(subnetIds).size === subnetIds.length, {
      message: 'Each subnet can be listed once',
    }),
});

/** /api/vpc/route-tables: list, details, create, delete, routes, associations, main. */
export function createRouteTablesRoutes(context: VpcContext) {
  return new Hono()
    .get('/', validate('query', vpcQuery), async (request) =>
      request.json({
        routeTables: await listRouteTableSummaries(context.ec2(), request.req.valid('query').vpcId),
      }),
    )
    .post('/', validate('json', createSchema), async (request) => {
      const routeTable = await createRouteTable(context.ec2(), request.req.valid('json'));
      return request.json({ routeTable }, 201);
    })
    .get('/:routeTableId', validate('param', routeTableParam), async (request) =>
      request.json({
        routeTable: await getRouteTable(context.ec2(), request.req.valid('param').routeTableId),
      }),
    )
    .get('/:routeTableId/targets', validate('param', routeTableParam), async (request) =>
      request.json(await listRouteTargets(context.ec2(), request.req.valid('param').routeTableId)),
    )
    .put(
      '/:routeTableId/routes',
      validate('param', routeTableParam),
      validate('json', saveRoutesSchema),
      async (request) => {
        await saveRoutes(
          context.ec2(),
          request.req.valid('param').routeTableId,
          request.req.valid('json').routes,
        );
        return request.body(null, 204);
      },
    )
    .put(
      '/:routeTableId/subnet-associations',
      validate('param', routeTableParam),
      validate('json', associationsSchema),
      async (request) => {
        await saveSubnetAssociations(
          context.ec2(),
          request.req.valid('param').routeTableId,
          request.req.valid('json').subnetIds,
        );
        return request.body(null, 204);
      },
    )
    .post('/:routeTableId/main', validate('param', routeTableParam), async (request) => {
      await setMainRouteTable(context.ec2(), request.req.valid('param').routeTableId);
      return request.body(null, 204);
    })
    .delete('/:routeTableId', validate('param', routeTableParam), async (request) => {
      await deleteRouteTable(context.ec2(), request.req.valid('param').routeTableId);
      return request.body(null, 204);
    });
}
