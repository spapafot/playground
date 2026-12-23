import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import { egressOnlyGatewayIdSchema, nameSchema, tagsSchema, vpcIdSchema } from '../vpc-ids.js';
import {
  createEgressOnlyGateway,
  deleteEgressOnlyGateway,
  getEgressOnlyGateway,
  listEgressOnlyGateways,
} from './egress-only-gateways-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const gatewayParam = z.object({ gatewayId: egressOnlyGatewayIdSchema });

const createSchema = z.object({
  name: nameSchema.optional(),
  vpcId: vpcIdSchema,
  tags: tagsSchema.default([]),
});

/** /api/vpc/egress-only-internet-gateways: list, details, create and delete. */
export function createEgressOnlyGatewaysRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({ egressOnlyInternetGateways: await listEgressOnlyGateways(context.ec2()) }),
    )
    .post('/', validate('json', createSchema), async (request) => {
      const egressOnlyInternetGateway = await createEgressOnlyGateway(
        context.ec2(),
        request.req.valid('json'),
      );
      return request.json({ egressOnlyInternetGateway }, HTTP_CREATED);
    })
    .get('/:gatewayId', validate('param', gatewayParam), async (request) =>
      request.json({
        egressOnlyInternetGateway: await getEgressOnlyGateway(
          context.ec2(),
          request.req.valid('param').gatewayId,
        ),
      }),
    )
    .delete('/:gatewayId', validate('param', gatewayParam), async (request) => {
      await deleteEgressOnlyGateway(context.ec2(), request.req.valid('param').gatewayId);
      return request.body(null, HTTP_NO_CONTENT);
    });
}
