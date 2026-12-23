import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import {
  egressOnlyGatewayIdSchema,
  instanceIdSchema,
  internetGatewayIdSchema,
  ipv4CidrSchema,
  natGatewayIdSchema,
  networkInterfaceIdSchema,
  peeringConnectionIdSchema,
  prefixListIdSchema,
  routeTableIdSchema,
  subnetIdSchema,
  tagsSchema,
  transitGatewayIdSchema,
  virtualPrivateGatewayIdSchema,
  vpcEndpointIdSchema,
  vpcIdSchema,
} from '../vpc-ids.js';
import { listRouteTargets } from './route-targets-service.js';
import {
  type EditableTargetType,
  createRouteTable,
  deleteRouteTable,
  destinationKey,
  EDITABLE_TARGET_TYPES,
  getRouteTable,
  isPrefixListId,
  listRouteTableSummaries,
  saveEdgeAssociations,
  saveRoutePropagation,
  saveRoutes,
  saveSubnetAssociations,
  setMainRouteTable,
} from './route-tables-service.js';

const MAX_NAME_LENGTH = 256;
// EC2's default quota: 50 routes per route table, 200 subnets per VPC
const MAX_ROUTES = 50;
const MAX_SUBNETS = 200;
/** A VPC has one internet gateway and one virtual private gateway; detached ones can stay. */
const MAX_EDGE_GATEWAYS = 50;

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
  'egress-only-internet-gateway': egressOnlyGatewayIdSchema,
  'gateway-load-balancer-endpoint': vpcEndpointIdSchema,
  instance: instanceIdSchema,
  'internet-gateway': internetGatewayIdSchema,
  'nat-gateway': natGatewayIdSchema,
  'network-interface': networkInterfaceIdSchema,
  'peering-connection': peeringConnectionIdSchema,
  'transit-gateway': transitGatewayIdSchema,
  'virtual-private-gateway': virtualPrivateGatewayIdSchema,
} as const satisfies Record<EditableTargetType, z.ZodType>;

function isRouteDestination(value: string): boolean {
  return (
    ipv4CidrSchema.safeParse(value).success ||
    IPV6_CIDR.test(value) ||
    prefixListIdSchema.safeParse(value).success
  );
}

const routeSchema = z
  .object({
    destination: z.string().trim().refine(isRouteDestination, {
      message: 'Expected an IPv4 or IPv6 CIDR block such as 0.0.0.0/0, or a prefix list ID',
    }),
    targetType: z.enum(EDITABLE_TARGET_TYPES),
    targetId: z.string(),
  })
  .refine((route) => TARGET_ID_SCHEMAS[route.targetType].safeParse(route.targetId).success, {
    message: 'The target ID does not match the target type',
    path: ['targetId'],
  })
  // It would read back like the route of a gateway endpoint, which nobody can edit
  .refine(
    (route) =>
      route.targetType !== 'gateway-load-balancer-endpoint' || !isPrefixListId(route.destination),
    {
      message: 'A Gateway Load Balancer endpoint takes a CIDR block as its destination',
      path: ['destination'],
    },
  );

const saveRoutesSchema = z.object({
  routes: z
    .array(routeSchema)
    .max(MAX_ROUTES)
    .refine(
      (routes) =>
        new Set(routes.map((route) => destinationKey(route.destination))).size === routes.length,
      { message: 'Each destination can have only one route' },
    ),
  previousRoutes: z.array(
    z.object({
      destination: z.string(),
      targetType: z.enum(EDITABLE_TARGET_TYPES),
      targetId: z.string(),
    }),
  ),
});

const associationsSchema = z.object({
  subnetIds: z
    .array(subnetIdSchema)
    .max(MAX_SUBNETS)
    .refine((subnetIds) => new Set(subnetIds).size === subnetIds.length, {
      message: 'Each subnet can be listed once',
    }),
  previousSubnetIds: z.array(z.string()),
});

const edgeAssociationsSchema = z.object({
  gatewayIds: z
    .array(z.union([internetGatewayIdSchema, virtualPrivateGatewayIdSchema]))
    .max(MAX_EDGE_GATEWAYS)
    .refine((gatewayIds) => new Set(gatewayIds).size === gatewayIds.length, {
      message: 'Each gateway can be listed once',
    }),
  previousGatewayIds: z.array(z.string()),
});

const propagationSchema = z.object({
  gatewayIds: z
    .array(virtualPrivateGatewayIdSchema)
    .max(MAX_EDGE_GATEWAYS)
    .refine((gatewayIds) => new Set(gatewayIds).size === gatewayIds.length, {
      message: 'Each gateway can be listed once',
    }),
  previousGatewayIds: z.array(z.string()),
});

/**
 * /api/vpc/route-tables: list, details, create, delete, routes, associations, propagation, main.
 * The PUT routes take the whole wanted list and the one that the page showed when it opened.
 */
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
      request.json({
        targets: await listRouteTargets(context.ec2(), request.req.valid('param').routeTableId),
      }),
    )
    .put(
      '/:routeTableId/routes',
      validate('param', routeTableParam),
      validate('json', saveRoutesSchema),
      async (request) => {
        const { routeTableId } = request.req.valid('param');
        const { routes, previousRoutes } = request.req.valid('json');
        await saveRoutes(context.ec2(), routeTableId, routes, previousRoutes);
        return request.body(null, 204);
      },
    )
    .put(
      '/:routeTableId/subnet-associations',
      validate('param', routeTableParam),
      validate('json', associationsSchema),
      async (request) => {
        const { routeTableId } = request.req.valid('param');
        const { subnetIds, previousSubnetIds } = request.req.valid('json');
        await saveSubnetAssociations(context.ec2(), routeTableId, subnetIds, previousSubnetIds);
        return request.body(null, 204);
      },
    )
    .put(
      '/:routeTableId/edge-associations',
      validate('param', routeTableParam),
      validate('json', edgeAssociationsSchema),
      async (request) => {
        const { routeTableId } = request.req.valid('param');
        const { gatewayIds, previousGatewayIds } = request.req.valid('json');
        await saveEdgeAssociations(context.ec2(), routeTableId, gatewayIds, previousGatewayIds);
        return request.body(null, 204);
      },
    )
    .put(
      '/:routeTableId/route-propagation',
      validate('param', routeTableParam),
      validate('json', propagationSchema),
      async (request) => {
        const { routeTableId } = request.req.valid('param');
        const { gatewayIds, previousGatewayIds } = request.req.valid('json');
        await saveRoutePropagation(context.ec2(), routeTableId, gatewayIds, previousGatewayIds);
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
