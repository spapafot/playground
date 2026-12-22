import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { tagListSchema } from '../security-groups/network-security-helpers.js';
import { createNetworkInterfacesService } from './network-interfaces-service.js';

const NETWORK_INTERFACE_ID_PATTERN = /^eni-[0-9a-f]+$/;
const INSTANCE_ID_PATTERN = /^i-[0-9a-f]+$/;
const SUBNET_ID_PATTERN = /^subnet-[0-9a-f]+$/;
const GROUP_ID_PATTERN = /^sg-[0-9a-f]+$/;
const IPV4_PATTERN = /^\d{1,3}(\.\d{1,3}){3}$/;
const MAX_DESCRIPTION_LENGTH = 255;
// EC2 allows up to 5 security groups per network interface by default
const MAX_GROUPS = 5;
// The largest instance types hold 50 addresses on one network interface
const MAX_ADDRESSES_PER_CHANGE = 50;

const networkInterfaceParam = z.object({
  networkInterfaceId: z
    .string()
    .regex(NETWORK_INTERFACE_ID_PATTERN, 'Expected a network interface ID such as eni-0abc'),
});

const groupIds = z.array(z.string().regex(GROUP_ID_PATTERN)).max(MAX_GROUPS);

const createSchema = z.object({
  subnetId: z.string().regex(SUBNET_ID_PATTERN, 'Expected a subnet ID such as subnet-0abc'),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  interfaceType: z.enum(['interface', 'efa', 'efa-only']).default('interface'),
  privateIpAddress: z.string().regex(IPV4_PATTERN, 'Expected an IPv4 address').optional(),
  groupIds: groupIds.default([]),
  tags: tagListSchema,
});

const attachSchema = z.object({ instanceId: z.string().regex(INSTANCE_ID_PATTERN) });

const detachSchema = z.object({ force: z.boolean().default(false) });

const changeSchema = z.union([
  z.object({ description: z.string().max(MAX_DESCRIPTION_LENGTH) }).strict(),
  z.object({ sourceDestCheck: z.boolean() }).strict(),
  z.object({ groupIds: groupIds.min(1, 'Select at least one security group') }).strict(),
  z.object({ deleteOnTermination: z.boolean() }).strict(),
]);

const ipv4List = z
  .array(z.ipv4('Expected an IPv4 address'))
  .max(MAX_ADDRESSES_PER_CHANGE)
  .default([]);
const ipv6List = z
  .array(z.ipv6('Expected an IPv6 address'))
  .max(MAX_ADDRESSES_PER_CHANGE)
  .default([]);
const addressCount = z.number().int().min(0).max(MAX_ADDRESSES_PER_CHANGE).default(0);
const ipAddressChangeSchema = z.object({
  unassignIpv4: ipv4List,
  unassignIpv6: ipv6List,
  assignIpv4: ipv4List,
  assignIpv4Count: addressCount,
  assignIpv6: ipv6List,
  assignIpv6Count: addressCount,
  allowReassignment: z.boolean().default(false),
});

export function createNetworkInterfacesRoutes(clients: Ec2Context) {
  const service = createNetworkInterfacesService(clients.ec2);
  return new Hono()
    .get('/', async (context) =>
      context.json({ networkInterfaces: await service.listNetworkInterfaces() }),
    )
    .get('/instance-options', async (context) =>
      context.json({ instances: await service.listInstanceOptions() }),
    )
    .post('/', validate('json', createSchema), async (context) =>
      context.json(
        { networkInterface: await service.createNetworkInterface(context.req.valid('json')) },
        201,
      ),
    )
    .get('/:networkInterfaceId', validate('param', networkInterfaceParam), async (context) =>
      context.json({
        networkInterface: await service.getNetworkInterface(
          context.req.valid('param').networkInterfaceId,
        ),
      }),
    )
    .post(
      '/:networkInterfaceId/attach',
      validate('param', networkInterfaceParam),
      validate('json', attachSchema),
      async (context) =>
        context.json(
          await service.attachNetworkInterface(
            context.req.valid('param').networkInterfaceId,
            context.req.valid('json').instanceId,
          ),
        ),
    )
    .post(
      '/:networkInterfaceId/detach',
      validate('param', networkInterfaceParam),
      validate('json', detachSchema),
      async (context) => {
        await service.detachNetworkInterface(
          context.req.valid('param').networkInterfaceId,
          context.req.valid('json').force,
        );
        return context.body(null, 204);
      },
    )
    .patch(
      '/:networkInterfaceId',
      validate('param', networkInterfaceParam),
      validate('json', changeSchema),
      async (context) => {
        await service.modifyNetworkInterface(
          context.req.valid('param').networkInterfaceId,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:networkInterfaceId/ip-addresses',
      validate('param', networkInterfaceParam),
      validate('json', ipAddressChangeSchema),
      async (context) => {
        await service.changeIpAddresses(
          context.req.valid('param').networkInterfaceId,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .delete('/:networkInterfaceId', validate('param', networkInterfaceParam), async (context) => {
      await service.deleteNetworkInterface(context.req.valid('param').networkInterfaceId);
      return context.body(null, 204);
    });
}
