import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import {
  cidrReservationIdSchema,
  ipv4CidrSchema,
  ipv6CidrSchema,
  networkAclIdSchema,
  routeTableIdSchema,
  subnetCidrAssociationIdSchema,
  subnetIdSchema,
  subnetIpv6CidrSchema,
  tagsSchema,
  vpcIdSchema,
} from '../vpc-ids.js';
import { setSubnetNetworkAcl } from '../network-acls/network-acls-service.js';
import {
  addSubnetIpv6CidrBlock,
  createCidrReservation,
  deleteCidrReservation,
  listCidrReservations,
  removeSubnetIpv6CidrBlock,
} from './subnet-cidrs-service.js';
import {
  createSubnets,
  deleteSubnet,
  getSubnet,
  listSubnets,
  setSubnetRouteTable,
  updateSubnetSettings,
} from './subnets-service.js';

// The console's "The name can be up to 256 characters long."
const MAX_NAME_LENGTH = 256;
// EC2 limits most descriptions to 255 characters
const MAX_DESCRIPTION_LENGTH = 255;
// The console's Create subnet has no limit; 50 keeps one request reasonable
const MAX_SUBNETS_PER_REQUEST = 50;
const ZONE_NAME_PATTERN = /^[a-z]{2}(-[a-z]+)+-\d[a-z]$/;

const subnetParam = z.object({ subnetId: subnetIdSchema });
const vpcQuery = z.object({ vpcId: vpcIdSchema.optional() });

const newSubnetSchema = z.object({
  name: z.string().max(MAX_NAME_LENGTH).optional(),
  availabilityZone: z
    .string()
    .regex(ZONE_NAME_PATTERN, 'Expected an Availability Zone such as us-east-1a')
    .optional(),
  cidrBlock: ipv4CidrSchema,
  ipv6CidrBlock: subnetIpv6CidrSchema.optional(),
  tags: tagsSchema.default([]),
});

const createSchema = z.object({
  vpcId: vpcIdSchema,
  subnets: z.array(newSubnetSchema).min(1).max(MAX_SUBNETS_PER_REQUEST),
});

const settingsSchema = z
  .object({
    mapPublicIpOnLaunch: z.boolean().optional(),
    hostnameType: z.enum(['ip-name', 'resource-name']).optional(),
    enableResourceNameDnsARecord: z.boolean().optional(),
    assignIpv6AddressOnCreation: z.boolean().optional(),
    enableDns64: z.boolean().optional(),
    enableResourceNameDnsAAAARecord: z.boolean().optional(),
  })
  .refine((settings) => Object.values(settings).some((value) => value !== undefined), {
    message: 'Change at least one setting',
  });

const routeTableSchema = z.object({ routeTableId: routeTableIdSchema });
const networkAclSchema = z.object({ networkAclId: networkAclIdSchema });

const ipv6CidrBlockParam = subnetParam.extend({ associationId: subnetCidrAssociationIdSchema });
const ipv6CidrBlockSchema = z.object({ cidrBlock: subnetIpv6CidrSchema });

const reservationParam = subnetParam.extend({ reservationId: cidrReservationIdSchema });
const reservationSchema = z.object({
  reservationType: z.enum(['prefix', 'explicit']),
  cidrBlock: z.union([ipv4CidrSchema, ipv6CidrSchema], {
    error: 'Expected a CIDR block such as 10.0.0.16/28',
  }),
  description: z.string().trim().max(MAX_DESCRIPTION_LENGTH).optional(),
});

/**
 * /api/vpc/subnets. POST creates the subnets in order and answers 201 with the created ones;
 * when a later subnet fails, `failure` names it and the ones before it stay. A failure of the
 * first subnet is an ordinary error response.
 */
export function createSubnetsRoutes(context: VpcContext) {
  return new Hono()
    .get('/', validate('query', vpcQuery), async (request) =>
      request.json({
        subnets: await listSubnets(context.ec2(), request.req.valid('query').vpcId),
      }),
    )
    .post('/', validate('json', createSchema), async (request) =>
      request.json(await createSubnets(context.ec2(), request.req.valid('json')), 201),
    )
    .get('/:subnetId', validate('param', subnetParam), async (request) =>
      request.json({ subnet: await getSubnet(context.ec2(), request.req.valid('param').subnetId) }),
    )
    .patch(
      '/:subnetId/settings',
      validate('param', subnetParam),
      validate('json', settingsSchema),
      async (request) => {
        await updateSubnetSettings(
          context.ec2(),
          request.req.valid('param').subnetId,
          request.req.valid('json'),
        );
        return request.body(null, 204);
      },
    )
    .put(
      '/:subnetId/route-table',
      validate('param', subnetParam),
      validate('json', routeTableSchema),
      async (request) => {
        await setSubnetRouteTable(
          context.ec2(),
          request.req.valid('param').subnetId,
          request.req.valid('json').routeTableId,
        );
        return request.body(null, 204);
      },
    )
    .put(
      '/:subnetId/network-acl',
      validate('param', subnetParam),
      validate('json', networkAclSchema),
      async (request) => {
        await setSubnetNetworkAcl(
          context.ec2(),
          request.req.valid('param').subnetId,
          request.req.valid('json').networkAclId,
        );
        return request.body(null, 204);
      },
    )
    .post(
      '/:subnetId/ipv6-cidr-blocks',
      validate('param', subnetParam),
      validate('json', ipv6CidrBlockSchema),
      async (request) => {
        const ipv6CidrBlock = await addSubnetIpv6CidrBlock(
          context.ec2(),
          request.req.valid('param').subnetId,
          request.req.valid('json').cidrBlock,
        );
        return request.json({ ipv6CidrBlock }, 201);
      },
    )
    .delete(
      '/:subnetId/ipv6-cidr-blocks/:associationId',
      validate('param', ipv6CidrBlockParam),
      async (request) => {
        const { subnetId, associationId } = request.req.valid('param');
        await removeSubnetIpv6CidrBlock(context.ec2(), subnetId, associationId);
        return request.body(null, 204);
      },
    )
    .get('/:subnetId/cidr-reservations', validate('param', subnetParam), async (request) =>
      request.json({
        cidrReservations: await listCidrReservations(
          context.ec2(),
          request.req.valid('param').subnetId,
        ),
      }),
    )
    .post(
      '/:subnetId/cidr-reservations',
      validate('param', subnetParam),
      validate('json', reservationSchema),
      async (request) => {
        const cidrReservation = await createCidrReservation(
          context.ec2(),
          request.req.valid('param').subnetId,
          request.req.valid('json'),
        );
        return request.json({ cidrReservation }, 201);
      },
    )
    .delete(
      '/:subnetId/cidr-reservations/:reservationId',
      validate('param', reservationParam),
      async (request) => {
        const { subnetId, reservationId } = request.req.valid('param');
        await deleteCidrReservation(context.ec2(), subnetId, reservationId);
        return request.body(null, 204);
      },
    )
    .delete('/:subnetId', validate('param', subnetParam), async (request) => {
      await deleteSubnet(context.ec2(), request.req.valid('param').subnetId);
      return request.body(null, 204);
    });
}
