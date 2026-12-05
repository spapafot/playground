import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { createNetworkService } from './network-service.js';

const VPC_ID_PATTERN = /^vpc-[0-9a-f]+$/;

const vpcQuery = z.object({
  vpcId: z.string().regex(VPC_ID_PATTERN, 'Expected a VPC ID such as vpc-0123abcd').optional(),
});

/** Lookups the other EC2 areas share: VPCs, subnets, Availability Zones, security groups. */
export function createNetworkRoutes(clients: Ec2Context) {
  const service = createNetworkService(clients.ec2);
  return new Hono()
    .get('/vpcs', async (context) => context.json({ vpcs: await service.listVpcs() }))
    .get('/subnets', validate('query', vpcQuery), async (context) =>
      context.json({ subnets: await service.listSubnets(context.req.valid('query').vpcId) }),
    )
    .get('/availability-zones', async (context) =>
      context.json({ availabilityZones: await service.listAvailabilityZones() }),
    )
    .get('/security-groups', validate('query', vpcQuery), async (context) =>
      context.json({
        securityGroups: await service.listSecurityGroups(context.req.valid('query').vpcId),
      }),
    );
}
