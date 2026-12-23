import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import { customerGatewayIdSchema, nameSchema, tagsSchema } from '../vpc-ids.js';
import { customerGatewaySettingsSchema } from './customer-gateway-schema.js';
import {
  createCustomerGateway,
  deleteCustomerGateway,
  getCustomerGateway,
  listCustomerGateways,
} from './customer-gateways-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const gatewayParam = z.object({ gatewayId: customerGatewayIdSchema });

const createSchema = customerGatewaySettingsSchema.and(
  z.object({ name: nameSchema.optional(), tags: tagsSchema.default([]) }),
);

/** /api/vpc/customer-gateways: list, details, create and delete. */
export function createCustomerGatewaysRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({ customerGateways: await listCustomerGateways(context.ec2()) }),
    )
    .post('/', validate('json', createSchema), async (request) =>
      request.json(
        { customerGateway: await createCustomerGateway(context.ec2(), request.req.valid('json')) },
        HTTP_CREATED,
      ),
    )
    .get('/:gatewayId', validate('param', gatewayParam), async (request) =>
      request.json({
        customerGateway: await getCustomerGateway(
          context.ec2(),
          request.req.valid('param').gatewayId,
        ),
      }),
    )
    .delete('/:gatewayId', validate('param', gatewayParam), async (request) => {
      await deleteCustomerGateway(context.ec2(), request.req.valid('param').gatewayId);
      return request.body(null, HTTP_NO_CONTENT);
    });
}
