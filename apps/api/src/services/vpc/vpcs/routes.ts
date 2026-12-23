import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import { dhcpOptionsIdSchema, vpcCidrAssociationIdSchema, vpcIdSchema } from '../vpc-ids.js';
import { ENCRYPTION_CONTROL_CHOICES } from '../encryption-controls/encryption-controls-service.js';
import { addVpcCidrBlock, removeVpcCidrBlock } from './vpc-cidr-service.js';
import { getVpcResourceMap } from './resource-map-service.js';
import { deleteVpc } from './vpc-delete-service.js';
import { otherTagsSchema, tenancySchema, vpcCidrSchema, vpcNameSchema } from './vpc-schemas.js';
import {
  createDefaultVpc,
  createVpc,
  getVpc,
  listVpcs,
  updateVpcSettings,
} from './vpcs-service.js';

const HTTP_NO_CONTENT = 204;

const vpcParamSchema = z.object({ vpcId: vpcIdSchema });

const createVpcSchema = z.object({
  name: vpcNameSchema.optional(),
  cidrBlock: vpcCidrSchema,
  amazonProvidedIpv6CidrBlock: z.boolean().default(false),
  tenancy: tenancySchema.default('default'),
  encryptionControl: z.enum(ENCRYPTION_CONTROL_CHOICES).default('none'),
  tags: otherTagsSchema.default([]),
});

const settingsSchema = z
  .object({
    dnsResolution: z.boolean().optional(),
    dnsHostnames: z.boolean().optional(),
    networkAddressUsageMetrics: z.boolean().optional(),
    // "default" is EC2's word for no option set
    dhcpOptionsId: z.union([dhcpOptionsIdSchema, z.literal('default')]).optional(),
  })
  .refine((settings) => Object.values(settings).some((value) => value !== undefined), {
    message: 'Send at least one setting',
  });

const cidrBlockParamSchema = vpcParamSchema.extend({
  associationId: vpcCidrAssociationIdSchema,
});

/** The IPv6 block is always an Amazon-provided /56, so there is nothing else to send for it. */
const addCidrBlockSchema = z.discriminatedUnion('ipVersion', [
  z.object({ ipVersion: z.literal('ipv4'), cidrBlock: vpcCidrSchema }),
  z.object({ ipVersion: z.literal('ipv6') }),
]);

/** /api/vpc/vpcs: Your VPCs, VPC details with the resource map, Edit VPC settings, Delete VPC. */
export function createVpcsRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) => request.json({ vpcs: await listVpcs(context.ec2()) }))
    .post('/', validate('json', createVpcSchema), async (request) => {
      const vpc = await createVpc(context.ec2(), request.req.valid('json'));
      return request.json({ vpc }, 201);
    })
    .post('/default', async (request) =>
      request.json({ vpc: await createDefaultVpc(context.ec2()) }, 201),
    )
    .get('/:vpcId', validate('param', vpcParamSchema), async (request) =>
      request.json({ vpc: await getVpc(context.ec2(), request.req.valid('param').vpcId) }),
    )
    .get('/:vpcId/resource-map', validate('param', vpcParamSchema), async (request) =>
      request.json({
        resourceMap: await getVpcResourceMap(context.ec2(), request.req.valid('param').vpcId),
      }),
    )
    .patch(
      '/:vpcId/settings',
      validate('param', vpcParamSchema),
      validate('json', settingsSchema),
      async (request) => {
        await updateVpcSettings(
          context.ec2(),
          request.req.valid('param').vpcId,
          request.req.valid('json'),
        );
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .post(
      '/:vpcId/cidr-blocks',
      validate('param', vpcParamSchema),
      validate('json', addCidrBlockSchema),
      async (request) => {
        const cidrBlock = await addVpcCidrBlock(
          context.ec2(),
          request.req.valid('param').vpcId,
          request.req.valid('json'),
        );
        return request.json({ cidrBlock }, 201);
      },
    )
    .delete(
      '/:vpcId/cidr-blocks/:associationId',
      validate('param', cidrBlockParamSchema),
      async (request) => {
        const { vpcId, associationId } = request.req.valid('param');
        await removeVpcCidrBlock(context.ec2(), vpcId, associationId);
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .delete('/:vpcId', validate('param', vpcParamSchema), async (request) => {
      await deleteVpc(context.ec2(), request.req.valid('param').vpcId);
      return request.body(null, HTTP_NO_CONTENT);
    });
}
