import { type Context, Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import {
  ipv4CidrSchema,
  ipv6CidrSchema,
  nameSchema,
  prefixListIdSchema,
  tagsSchema,
  transitGatewayAttachmentIdSchema,
  transitGatewayIdSchema,
  transitGatewayRouteTableIdSchema,
} from '../vpc-ids.js';
import {
  createTransitGatewayRouteTable,
  deleteTransitGatewayRouteTable,
  getTransitGatewayRouteTable,
  listTransitGatewayRouteTables,
} from './route-tables-service.js';
import {
  createAssociation,
  createPrefixListReference,
  createPropagation,
  createStaticRoute,
  deleteAssociation,
  deletePrefixListReference,
  deletePropagation,
  deleteStaticRoute,
  replaceStaticRoute,
  updatePrefixListReference,
} from './table-entries-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const tableParam = z.object({ routeTableId: transitGatewayRouteTableIdSchema });
const attachmentParam = tableParam.extend({ attachmentId: transitGatewayAttachmentIdSchema });
const referenceParam = tableParam.extend({ prefixListId: prefixListIdSchema });
const destinationSchema = z.union([ipv4CidrSchema, ipv6CidrSchema]);
/** An attachment, or null to drop the traffic. */
const targetSchema = transitGatewayAttachmentIdSchema.nullable();

const createSchema = z.object({
  name: nameSchema.optional(),
  transitGatewayId: transitGatewayIdSchema,
  tags: tagsSchema.default([]),
});
const routeSchema = z.object({ destination: destinationSchema, target: targetSchema });
const destinationQuery = z.object({ destination: destinationSchema });
const referenceTargetSchema = z.object({ target: targetSchema });

function noContent(request: Context) {
  return request.body(null, HTTP_NO_CONTENT);
}

/** /api/vpc/transit-gateway-route-tables: the tables, and the entries of their tabs. */
export function createTransitGatewayRouteTablesRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({
        transitGatewayRouteTables: await listTransitGatewayRouteTables(context.ec2()),
      }),
    )
    .post('/', validate('json', createSchema), async (request) =>
      request.json(
        {
          transitGatewayRouteTable: await createTransitGatewayRouteTable(
            context.ec2(),
            request.req.valid('json'),
          ),
        },
        HTTP_CREATED,
      ),
    )
    .get('/:routeTableId', validate('param', tableParam), async (request) =>
      request.json({
        transitGatewayRouteTable: await getTransitGatewayRouteTable(
          context.ec2(),
          request.req.valid('param').routeTableId,
        ),
      }),
    )
    .delete('/:routeTableId', validate('param', tableParam), async (request) => {
      await deleteTransitGatewayRouteTable(context.ec2(), request.req.valid('param').routeTableId);
      return noContent(request);
    })
    .put(
      '/:routeTableId/associations/:attachmentId',
      validate('param', attachmentParam),
      async (request) => {
        await createAssociation(context.ec2(), request.req.valid('param'));
        return noContent(request);
      },
    )
    .delete(
      '/:routeTableId/associations/:attachmentId',
      validate('param', attachmentParam),
      async (request) => {
        await deleteAssociation(context.ec2(), request.req.valid('param'));
        return noContent(request);
      },
    )
    .put(
      '/:routeTableId/propagations/:attachmentId',
      validate('param', attachmentParam),
      async (request) => {
        await createPropagation(context.ec2(), request.req.valid('param'));
        return noContent(request);
      },
    )
    .delete(
      '/:routeTableId/propagations/:attachmentId',
      validate('param', attachmentParam),
      async (request) => {
        await deletePropagation(context.ec2(), request.req.valid('param'));
        return noContent(request);
      },
    )
    .post(
      '/:routeTableId/routes',
      validate('param', tableParam),
      validate('json', routeSchema),
      async (request) => {
        await createStaticRoute(context.ec2(), {
          ...request.req.valid('param'),
          ...request.req.valid('json'),
        });
        return noContent(request);
      },
    )
    .put(
      '/:routeTableId/routes',
      validate('param', tableParam),
      validate('json', routeSchema),
      async (request) => {
        await replaceStaticRoute(context.ec2(), {
          ...request.req.valid('param'),
          ...request.req.valid('json'),
        });
        return noContent(request);
      },
    )
    .delete(
      '/:routeTableId/routes',
      validate('param', tableParam),
      validate('query', destinationQuery),
      async (request) => {
        await deleteStaticRoute(
          context.ec2(),
          request.req.valid('param').routeTableId,
          request.req.valid('query').destination,
        );
        return noContent(request);
      },
    )
    .post(
      '/:routeTableId/prefix-list-references/:prefixListId',
      validate('param', referenceParam),
      validate('json', referenceTargetSchema),
      async (request) => {
        await createPrefixListReference(context.ec2(), {
          ...request.req.valid('param'),
          ...request.req.valid('json'),
        });
        return noContent(request);
      },
    )
    .put(
      '/:routeTableId/prefix-list-references/:prefixListId',
      validate('param', referenceParam),
      validate('json', referenceTargetSchema),
      async (request) => {
        await updatePrefixListReference(context.ec2(), {
          ...request.req.valid('param'),
          ...request.req.valid('json'),
        });
        return noContent(request);
      },
    )
    .delete(
      '/:routeTableId/prefix-list-references/:prefixListId',
      validate('param', referenceParam),
      async (request) => {
        const { routeTableId, prefixListId } = request.req.valid('param');
        await deletePrefixListReference(context.ec2(), routeTableId, prefixListId);
        return noContent(request);
      },
    );
}
