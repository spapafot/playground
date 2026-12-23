import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { tagListSchema } from '../security-groups/network-security-helpers.js';
import { createElasticIpsService } from './elastic-ips-service.js';

const ALLOCATION_ID_PATTERN = /^eipalloc-[0-9a-f]+$/;
const ASSOCIATION_ID_PATTERN = /^eipassoc-[0-9a-f]+$/;
const INSTANCE_ID_PATTERN = /^i-[0-9a-f]+$/;
const NETWORK_INTERFACE_ID_PATTERN = /^eni-[0-9a-f]+$/;
const NETWORK_BORDER_GROUP_PATTERN = /^[a-z0-9-]+$/;
const IPV4_PATTERN = /^\d{1,3}(\.\d{1,3}){3}$/;

const ACCOUNT_ID_PATTERN = /^\d{12}$/;
const DOMAIN_NAME_PATTERN =
  /^(?=.{1,253}\.?$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}\.?$/i;

const allocationParam = z.object({
  allocationId: z
    .string()
    .regex(ALLOCATION_ID_PATTERN, 'Expected an allocation ID such as eipalloc-0abc'),
});

const allocateSchema = z.object({
  networkBorderGroup: z.string().regex(NETWORK_BORDER_GROUP_PATTERN).optional(),
  tags: tagListSchema,
});

const associateSchema = z
  .object({
    instanceId: z.string().regex(INSTANCE_ID_PATTERN).optional(),
    networkInterfaceId: z.string().regex(NETWORK_INTERFACE_ID_PATTERN).optional(),
    privateIpAddress: z.string().regex(IPV4_PATTERN).optional(),
    allowReassociation: z.boolean().default(false),
  })
  .refine((input) => Boolean(input.instanceId) !== Boolean(input.networkInterfaceId), {
    message: 'Choose an instance or a network interface',
  });

const disassociateSchema = z.object({
  associationId: z.string().regex(ASSOCIATION_ID_PATTERN),
});

const reverseDnsSchema = z.object({
  domainName: z
    .string()
    .regex(DOMAIN_NAME_PATTERN, 'Expected a domain name such as mail.example.com')
    .nullable(),
});

const transferSchema = z.object({
  accountId: z.string().regex(ACCOUNT_ID_PATTERN, 'Expected an account ID of 12 digits'),
});

export function createElasticIpsRoutes(clients: Ec2Context) {
  const service = createElasticIpsService(clients.ec2);
  return new Hono()
    .get('/', async (context) => context.json({ addresses: await service.listAddresses() }))
    .post('/', validate('json', allocateSchema), async (context) =>
      context.json({ address: await service.allocateAddress(context.req.valid('json')) }, 201),
    )
    .get('/:allocationId', validate('param', allocationParam), async (context) =>
      context.json({ address: await service.getAddress(context.req.valid('param').allocationId) }),
    )
    .post(
      '/:allocationId/associate',
      validate('param', allocationParam),
      validate('json', associateSchema),
      async (context) =>
        context.json(
          await service.associateAddress(
            context.req.valid('param').allocationId,
            context.req.valid('json'),
          ),
        ),
    )
    .post(
      '/:allocationId/disassociate',
      validate('param', allocationParam),
      validate('json', disassociateSchema),
      async (context) => {
        await service.disassociateAddress(context.req.valid('json').associationId);
        return context.body(null, 204);
      },
    )
    .put(
      '/:allocationId/reverse-dns',
      validate('param', allocationParam),
      validate('json', reverseDnsSchema),
      async (context) => {
        await service.updateReverseDns(
          context.req.valid('param').allocationId,
          context.req.valid('json').domainName,
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:allocationId/transfer',
      validate('param', allocationParam),
      validate('json', transferSchema),
      async (context) => {
        await service.enableTransfer(
          context.req.valid('param').allocationId,
          context.req.valid('json').accountId,
        );
        return context.body(null, 204);
      },
    )
    .delete('/:allocationId/transfer', validate('param', allocationParam), async (context) => {
      await service.disableTransfer(context.req.valid('param').allocationId);
      return context.body(null, 204);
    })
    .delete('/:allocationId', validate('param', allocationParam), async (context) => {
      await service.releaseAddress(context.req.valid('param').allocationId);
      return context.body(null, 204);
    });
}
