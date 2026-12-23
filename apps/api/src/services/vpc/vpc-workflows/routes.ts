import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import { ipv4CidrSchema } from '../vpc-ids.js';
import { ENCRYPTION_CONTROL_CHOICES } from '../encryption-controls/encryption-controls-service.js';
import { otherTagsSchema, tenancySchema, vpcCidrSchema } from '../vpcs/vpc-schemas.js';
import { DNS_HOSTNAMES_NEED_RESOLUTION } from '../vpcs/vpcs-service.js';
import { cidrContains, cidrsOverlap } from './workflow-cidr.js';
import { runVpcWorkflow } from './workflow-runner.js';

const MAX_AVAILABILITY_ZONES = 3;
const MAX_SUBNET_PREFIX = 28;
// Leaves room for the longest generated suffix ("-subnet-private6-us-east-1a") in a 256
// character Name tag
const MAX_NAME_PREFIX_LENGTH = 200;
const PRIVATE_SUBNETS_PER_ZONE = 2;

const subnetCidrSchema = ipv4CidrSchema.refine(
  (cidr) => Number(cidr.split('/')[1]) <= MAX_SUBNET_PREFIX,
  'Subnet CIDR blocks can be at most /28.',
);

const workflowSchema = z
  .object({
    namePrefix: z.string().trim().min(1).max(MAX_NAME_PREFIX_LENGTH).nullable(),
    cidrBlock: vpcCidrSchema,
    tenancy: tenancySchema.default('default'),
    encryptionControl: z.enum(ENCRYPTION_CONTROL_CHOICES).default('none'),
    availabilityZones: z.array(z.string().min(1)).min(1).max(MAX_AVAILABILITY_ZONES),
    publicSubnetCidrs: z.array(subnetCidrSchema).default([]),
    privateSubnetCidrs: z.array(subnetCidrSchema).default([]),
    natGateways: z.enum(['none', 'zonal']).default('none'),
    vpcEndpoints: z.enum(['none', 's3-gateway']).default('none'),
    ipv6: z.enum(['none', 'amazon']).default('none'),
    egressOnlyInternetGateway: z.boolean().default(false),
    dnsHostnames: z.boolean().default(true),
    dnsResolution: z.boolean().default(true),
    tags: otherTagsSchema.default([]),
  })
  .superRefine((input, context) => {
    const zoneCount = input.availabilityZones.length;
    const issue = (path: string, message: string) =>
      context.addIssue({ code: 'custom', path: [path], message });

    if (new Set(input.availabilityZones).size !== zoneCount) {
      issue('availabilityZones', 'Choose a different Availability Zone for each AZ');
    }
    if (![0, zoneCount].includes(input.publicSubnetCidrs.length)) {
      issue('publicSubnetCidrs', 'Send no public subnets or one per Availability Zone');
    }
    if (
      ![0, zoneCount, zoneCount * PRIVATE_SUBNETS_PER_ZONE].includes(
        input.privateSubnetCidrs.length,
      )
    ) {
      issue('privateSubnetCidrs', 'Send no private subnets, or one or two per Availability Zone');
    }
    if (input.natGateways === 'zonal' && input.publicSubnetCidrs.length === 0) {
      issue('natGateways', 'NAT gateways need public subnets');
    }
    if (input.egressOnlyInternetGateway) {
      if (input.ipv6 === 'none') {
        issue('egressOnlyInternetGateway', 'An egress-only internet gateway needs an IPv6 block');
      }
      if (input.privateSubnetCidrs.length === 0) {
        issue('egressOnlyInternetGateway', 'An egress-only internet gateway needs private subnets');
      }
    }
    if (input.dnsHostnames && !input.dnsResolution) {
      issue('dnsHostnames', DNS_HOSTNAMES_NEED_RESOLUTION);
    }
    const subnetCidrs = [...input.publicSubnetCidrs, ...input.privateSubnetCidrs];
    // The CIDR checks need valid blocks; the field schemas report the others
    if (!vpcCidrSchema.safeParse(input.cidrBlock).success) return;
    subnetCidrs.forEach((cidr, index) => {
      if (!cidrContains(input.cidrBlock, cidr)) {
        issue('subnets', `${cidr} is not within the VPC block ${input.cidrBlock}`);
      }
      const overlapping = subnetCidrs.slice(0, index).find((other) => cidrsOverlap(other, cidr));
      if (overlapping) issue('subnets', `${cidr} overlaps ${overlapping}`);
    });
  });

/** POST /api/vpc/vpc-workflows: "VPC and more", every step in one call. */
export function createVpcWorkflowsRoutes(context: VpcContext) {
  return new Hono().post('/', validate('json', workflowSchema), async (request) => {
    const workflow = await runVpcWorkflow(context.ec2(), request.req.valid('json'));
    return request.json({ workflow }, 201);
  });
}
