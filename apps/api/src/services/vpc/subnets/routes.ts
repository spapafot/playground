import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import {
  ipv4CidrSchema,
  networkAclIdSchema,
  routeTableIdSchema,
  subnetIdSchema,
  tagsSchema,
  vpcIdSchema,
} from '../vpc-ids.js';
import { setSubnetNetworkAcl } from '../network-acls/network-acls-service.js';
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
  })
  .refine((settings) => Object.values(settings).some((value) => value !== undefined), {
    message: 'Change at least one setting',
  });

const routeTableSchema = z.object({ routeTableId: routeTableIdSchema });
const networkAclSchema = z.object({ networkAclId: networkAclIdSchema });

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
    .delete('/:subnetId', validate('param', subnetParam), async (request) => {
      await deleteSubnet(context.ec2(), request.req.valid('param').subnetId);
      return request.body(null, 204);
    });
}
