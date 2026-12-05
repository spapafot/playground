import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import { internetGatewayIdSchema, tagsSchema, vpcIdSchema } from '../vpc-ids.js';
import {
  attachInternetGateway,
  createInternetGateway,
  deleteInternetGateway,
  detachInternetGateway,
  getInternetGateway,
  listInternetGateways,
} from './internet-gateways-service.js';

// EC2 tag values have up to 256 characters; the Name tag is one
const MAX_NAME_LENGTH = 256;

const gatewayParam = z.object({ internetGatewayId: internetGatewayIdSchema });

const createSchema = z.object({
  name: z.string().max(MAX_NAME_LENGTH).optional(),
  tags: tagsSchema.default([]),
});

const attachSchema = z.object({ vpcId: vpcIdSchema });

/**
 * /api/vpc/internet-gateways: list, details, create, attach, detach and delete. The VPC area
 * reads the list and attaches through these routes, so keep their shapes stable.
 */
export function createInternetGatewaysRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({ internetGateways: await listInternetGateways(context.ec2()) }),
    )
    .post('/', validate('json', createSchema), async (request) => {
      const internetGateway = await createInternetGateway(context.ec2(), request.req.valid('json'));
      return request.json({ internetGateway }, 201);
    })
    .get('/:internetGatewayId', validate('param', gatewayParam), async (request) =>
      request.json({
        internetGateway: await getInternetGateway(
          context.ec2(),
          request.req.valid('param').internetGatewayId,
        ),
      }),
    )
    .post(
      '/:internetGatewayId/attachment',
      validate('param', gatewayParam),
      validate('json', attachSchema),
      async (request) => {
        await attachInternetGateway(
          context.ec2(),
          request.req.valid('param').internetGatewayId,
          request.req.valid('json').vpcId,
        );
        return request.body(null, 204);
      },
    )
    .delete('/:internetGatewayId/attachment', validate('param', gatewayParam), async (request) => {
      await detachInternetGateway(context.ec2(), request.req.valid('param').internetGatewayId);
      return request.body(null, 204);
    })
    .delete('/:internetGatewayId', validate('param', gatewayParam), async (request) => {
      await deleteInternetGateway(context.ec2(), request.req.valid('param').internetGatewayId);
      return request.body(null, 204);
    });
}
