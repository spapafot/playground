import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { changesSchema } from '../changes-schema.js';
import { listEditSchema } from '../list-edits.js';
import type { VpcContext } from '../vpc-context.js';
import {
  ipv4CidrSchema,
  ipv6CidrSchema,
  nameSchema,
  tagsSchema,
  transitGatewayIdSchema,
  transitGatewayRouteTableIdSchema,
} from '../vpc-ids.js';
import {
  createTransitGateway,
  deleteTransitGateway,
  getTransitGateway,
  listTransitGateways,
  updateTransitGateway,
} from './transit-gateways-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_DESCRIPTION_LENGTH = 255;
const MAX_CIDR_BLOCKS = 5;

const gatewayParam = z.object({ gatewayId: transitGatewayIdSchema });
// EC2 checks the private ranges
const asnSchema = z.number().int().positive();

const optionsSchema = z.object({
  dnsSupport: z.boolean(),
  vpnEcmpSupport: z.boolean(),
  securityGroupReferencing: z.boolean(),
  defaultRouteTableAssociation: z.boolean(),
  defaultRouteTablePropagation: z.boolean(),
});

const cidrBlockSchema = z.union([ipv4CidrSchema, ipv6CidrSchema]);

const createSchema = optionsSchema.extend({
  cidrBlocks: z.array(cidrBlockSchema).max(MAX_CIDR_BLOCKS),
  name: nameSchema.optional(),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  amazonSideAsn: asnSchema.optional(),
  tags: tagsSchema.default([]),
});

const updateSchema = changesSchema({
  ...optionsSchema.shape,
  cidrBlocks: listEditSchema(cidrBlockSchema),
  description: z.string().max(MAX_DESCRIPTION_LENGTH),
  amazonSideAsn: asnSchema,
  encryptionSupport: z.boolean(),
  associationDefaultRouteTableId: transitGatewayRouteTableIdSchema,
  propagationDefaultRouteTableId: transitGatewayRouteTableIdSchema,
});

/** /api/vpc/transit-gateways: list, details, create, modify, delete. */
export function createTransitGatewaysRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({ transitGateways: await listTransitGateways(context.ec2()) }),
    )
    .post('/', validate('json', createSchema), async (request) =>
      request.json(
        { transitGateway: await createTransitGateway(context.ec2(), request.req.valid('json')) },
        HTTP_CREATED,
      ),
    )
    .get('/:gatewayId', validate('param', gatewayParam), async (request) =>
      request.json({
        transitGateway: await getTransitGateway(
          context.ec2(),
          request.req.valid('param').gatewayId,
        ),
      }),
    )
    .patch(
      '/:gatewayId',
      validate('param', gatewayParam),
      validate('json', updateSchema),
      async (request) => {
        await updateTransitGateway(
          context.ec2(),
          request.req.valid('param').gatewayId,
          request.req.valid('json'),
        );
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .delete('/:gatewayId', validate('param', gatewayParam), async (request) => {
      await deleteTransitGateway(context.ec2(), request.req.valid('param').gatewayId);
      return request.body(null, HTTP_NO_CONTENT);
    });
}
