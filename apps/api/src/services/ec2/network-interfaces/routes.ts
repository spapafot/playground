import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { tagListSchema } from '../security-groups/network-security-helpers.js';
import { createNetworkInterfacesService } from './network-interfaces-service.js';

const NETWORK_INTERFACE_ID_PATTERN = /^eni-[0-9a-f]+$/;
const ATTACHMENT_ID_PATTERN = /^eni-attach-[0-9a-f]+$/;
const INSTANCE_ID_PATTERN = /^i-[0-9a-f]+$/;
const SUBNET_ID_PATTERN = /^subnet-[0-9a-f]+$/;
const GROUP_ID_PATTERN = /^sg-[0-9a-f]+$/;
const IPV4_PATTERN = /^\d{1,3}(\.\d{1,3}){3}$/;
const MAX_DESCRIPTION_LENGTH = 255;
// EC2 allows up to 5 security groups per network interface by default
const MAX_GROUPS = 5;
// The largest instance types hold 50 addresses on one network interface
const MAX_ADDRESSES_PER_CHANGE = 50;

// No instance type has more ENA queues on one network interface
const MAX_ENA_QUEUES = 128;

const networkInterfaceParam = z.object({
  networkInterfaceId: z
    .string()
    .regex(NETWORK_INTERFACE_ID_PATTERN, 'Expected a network interface ID such as eni-0abc'),
});

const groupIds = z.array(z.string().regex(GROUP_ID_PATTERN)).max(MAX_GROUPS);

const prefixCount = z.object({ count: z.number().int().min(1).max(MAX_ADDRESSES_PER_CHANGE) });
const ipv4PrefixesSchema = z.union([
  prefixCount.strict(),
  z
    .object({
      prefixes: z.array(z.cidrv4('Expected an IPv4 prefix')).min(1).max(MAX_ADDRESSES_PER_CHANGE),
    })
    .strict(),
]);
const ipv6PrefixesSchema = z.union([
  prefixCount.strict(),
  z
    .object({
      prefixes: z.array(z.cidrv6('Expected an IPv6 prefix')).min(1).max(MAX_ADDRESSES_PER_CHANGE),
    })
    .strict(),
]);

const ipv6AddressesSchema = z.union([
  prefixCount.strict(),
  z
    .object({
      addresses: z.array(z.ipv6('Expected an IPv6 address')).min(1).max(MAX_ADDRESSES_PER_CHANGE),
    })
    .strict(),
]);

/** The ranges are the ones EC2 documents for connection tracking. */
const idleTimeoutsSchema = z
  .object({
    tcpEstablished: z.number().int().min(60).max(432_000).optional(),
    udpStream: z.number().int().min(60).max(180).optional(),
    udp: z.number().int().min(30).max(60).optional(),
  })
  .strict()
  .refine((timeouts) => Object.keys(timeouts).length > 0, 'Set at least one timeout');

const createSchema = z.object({
  subnetId: z.string().regex(SUBNET_ID_PATTERN, 'Expected a subnet ID such as subnet-0abc'),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  interfaceType: z.enum(['interface', 'efa', 'efa-only']).default('interface'),
  privateIpAddress: z.string().regex(IPV4_PATTERN, 'Expected an IPv4 address').optional(),
  ipv6Addresses: ipv6AddressesSchema.optional(),
  ipv4Prefixes: ipv4PrefixesSchema.optional(),
  ipv6Prefixes: ipv6PrefixesSchema.optional(),
  idleTimeouts: idleTimeoutsSchema.optional(),
  groupIds: groupIds.default([]),
  tags: tagListSchema,
});

const attachSchema = z.object({ instanceId: z.string().regex(INSTANCE_ID_PATTERN) });

const detachSchema = z.object({
  attachmentId: z.string().regex(ATTACHMENT_ID_PATTERN),
  force: z.boolean().default(false),
});

// Checked here because the emulator stores any number
const enaQueueCountSchema = z
  .number()
  .int()
  .min(1)
  .max(MAX_ENA_QUEUES)
  .refine((count) => Number.isInteger(Math.log2(count)), 'The queue count must be a power of 2');

const changeSchema = z.union([
  z.object({ description: z.string().max(MAX_DESCRIPTION_LENGTH) }).strict(),
  z.object({ sourceDestCheck: z.boolean() }).strict(),
  z
    .object({
      groupIds: groupIds.min(1, 'Select at least one security group'),
      loadedGroupIds: z.array(z.string()),
    })
    .strict(),
  z.object({ deleteOnTermination: z.boolean() }).strict(),
  z.object({ idleTimeouts: idleTimeoutsSchema }).strict(),
  z
    .object({ enaExpress: z.object({ enabled: z.boolean(), udpEnabled: z.boolean() }).strict() })
    .strict(),
  z.object({ enaQueueCount: enaQueueCountSchema.nullable() }).strict(),
  z
    .object({
      publicHostnameType: z.enum([
        'public-dual-stack-dns-name',
        'public-ipv4-dns-name',
        'public-ipv6-dns-name',
      ]),
    })
    .strict(),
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
  assignIpv4: ipv4List,
  assignIpv4Count: addressCount,
  unassignIpv6: ipv6List,
  assignIpv6: ipv6List,
  assignIpv6Count: addressCount,
  allowReassignment: z.boolean().default(false),
});

const ipv6PrefixChangeSchema = z
  .object({
    unassign: z
      .array(z.cidrv6('Expected an IPv6 prefix'))
      .max(MAX_ADDRESSES_PER_CHANGE)
      .default([]),
    assign: ipv6PrefixesSchema.optional(),
  })
  .refine(({ unassign, assign }) => unassign.length > 0 || assign !== undefined, {
    message: 'Send prefixes to unassign, to assign or both',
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
        const { attachmentId, force } = context.req.valid('json');
        await service.detachNetworkInterface(attachmentId, force);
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
    .put(
      '/:networkInterfaceId/ipv6-prefixes',
      validate('param', networkInterfaceParam),
      validate('json', ipv6PrefixChangeSchema),
      async (context) => {
        await service.changeIpv6Prefixes(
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
