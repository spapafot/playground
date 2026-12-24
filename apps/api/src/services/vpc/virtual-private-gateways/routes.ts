import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import { nameSchema, tagsSchema, virtualPrivateGatewayIdSchema, vpcIdSchema } from '../vpc-ids.js';
import {
  attachVirtualPrivateGateway,
  createVirtualPrivateGateway,
  deleteVirtualPrivateGateway,
  detachVirtualPrivateGateway,
  getVirtualPrivateGateway,
  listVirtualPrivateGateways,
} from './virtual-private-gateways-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const gatewayParam = z.object({ gatewayId: virtualPrivateGatewayIdSchema });

const createSchema = z.object({
  name: nameSchema.optional(),
  // The emulator checks the two private ranges
  amazonSideAsn: z.number().int().positive().optional(),
  tags: tagsSchema.default([]),
});

const attachSchema = z.object({ vpcId: vpcIdSchema });

/** /api/vpc/virtual-private-gateways: list, details, create, attach, detach and delete. */
export function createVirtualPrivateGatewaysRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({ virtualPrivateGateways: await listVirtualPrivateGateways(context.ec2()) }),
    )
    .post('/', validate('json', createSchema), async (request) => {
      const virtualPrivateGateway = await createVirtualPrivateGateway(
        context.ec2(),
        request.req.valid('json'),
      );
      return request.json({ virtualPrivateGateway }, HTTP_CREATED);
    })
    .get('/:gatewayId', validate('param', gatewayParam), async (request) =>
      request.json({
        virtualPrivateGateway: await getVirtualPrivateGateway(
          context.ec2(),
          request.req.valid('param').gatewayId,
        ),
      }),
    )
    .put(
      '/:gatewayId/attachment',
      validate('param', gatewayParam),
      validate('json', attachSchema),
      async (request) => {
        const { gatewayId } = request.req.valid('param');
        await attachVirtualPrivateGateway(
          context.ec2(),
          gatewayId,
          request.req.valid('json').vpcId,
        );
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .delete('/:gatewayId/attachment', validate('param', gatewayParam), async (request) => {
      await detachVirtualPrivateGateway(context.ec2(), request.req.valid('param').gatewayId);
      return request.body(null, HTTP_NO_CONTENT);
    })
    .delete('/:gatewayId', validate('param', gatewayParam), async (request) => {
      await deleteVirtualPrivateGateway(context.ec2(), request.req.valid('param').gatewayId);
      return request.body(null, HTTP_NO_CONTENT);
    });
}
