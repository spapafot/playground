import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import {
  addressAssociationIdSchema,
  allocationIdSchema,
  ipv4AddressSchema,
  nameSchema,
  natGatewayIdSchema,
  subnetIdSchema,
  tagsSchema,
} from '../vpc-ids.js';
import {
  addSecondaryAddresses,
  createNatGateway,
  deleteNatGateway,
  getNatGateway,
  listNatGateways,
  removeSecondaryAddresses,
} from './nat-gateways-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
/** The range of MaxDrainDurationSeconds. */
const MIN_DRAIN_SECONDS = 1;
const MAX_DRAIN_SECONDS = 4000;
/** A private NAT gateway holds up to eight addresses, the primary one included. */
const MAX_PRIVATE_SECONDARY_ADDRESSES = 7;

const gatewayParam = z.object({ natGatewayId: natGatewayIdSchema });

const createSchema = z
  .object({
    name: nameSchema.optional(),
    subnetId: subnetIdSchema,
    connectivityType: z.enum(['public', 'private']).default('public'),
    allocationId: allocationIdSchema.optional(),
    secondaryAllocationIds: z.array(allocationIdSchema).default([]),
    privateIpAddress: ipv4AddressSchema.optional(),
    tags: tagsSchema.default([]),
  })
  .refine((input) => input.connectivityType === 'private' || input.allocationId !== undefined, {
    path: ['allocationId'],
    message: 'A public NAT gateway needs an Elastic IP address',
  })
  .refine(
    (input) =>
      input.connectivityType === 'public' ||
      (input.allocationId === undefined && input.secondaryAllocationIds.length === 0),
    { path: ['allocationId'], message: 'A private NAT gateway takes no Elastic IP address' },
  );

const addressesSchema = z.array(ipv4AddressSchema).min(1);

const addSchema = z.union([
  z.strictObject({ allocationIds: z.array(allocationIdSchema).min(1) }),
  z.strictObject({ privateIpAddresses: addressesSchema }),
  z.strictObject({
    privateIpAddressCount: z.int().min(1).max(MAX_PRIVATE_SECONDARY_ADDRESSES),
  }),
]);

const maxDrainDurationSeconds = z.int().min(MIN_DRAIN_SECONDS).max(MAX_DRAIN_SECONDS).optional();

const removeSchema = z.union([
  z.strictObject({
    associationIds: z.array(addressAssociationIdSchema).min(1),
    maxDrainDurationSeconds,
  }),
  z.strictObject({ privateIpAddresses: addressesSchema, maxDrainDurationSeconds }),
]);

/** /api/vpc/nat-gateways: list, details, create, delete and the secondary addresses. */
export function createNatGatewaysRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({ natGateways: await listNatGateways(context.ec2()) }),
    )
    .post('/', validate('json', createSchema), async (request) => {
      const natGateway = await createNatGateway(context.ec2(), request.req.valid('json'));
      return request.json({ natGateway }, HTTP_CREATED);
    })
    .get('/:natGatewayId', validate('param', gatewayParam), async (request) =>
      request.json({
        natGateway: await getNatGateway(context.ec2(), request.req.valid('param').natGatewayId),
      }),
    )
    .delete('/:natGatewayId', validate('param', gatewayParam), async (request) => {
      await deleteNatGateway(context.ec2(), request.req.valid('param').natGatewayId);
      return request.body(null, HTTP_NO_CONTENT);
    })
    .post(
      '/:natGatewayId/secondary-addresses',
      validate('param', gatewayParam),
      validate('json', addSchema),
      async (request) => {
        await addSecondaryAddresses(
          context.ec2(),
          request.req.valid('param').natGatewayId,
          request.req.valid('json'),
        );
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .post(
      '/:natGatewayId/secondary-addresses/removal',
      validate('param', gatewayParam),
      validate('json', removeSchema),
      async (request) => {
        await removeSecondaryAddresses(
          context.ec2(),
          request.req.valid('param').natGatewayId,
          request.req.valid('json'),
        );
        return request.body(null, HTTP_NO_CONTENT);
      },
    );
}
