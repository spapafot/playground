import { z } from 'zod';
import { customerGatewaySettingsSchema } from '../customer-gateways/customer-gateway-schema.js';
import { changesSchema } from '../changes-schema.js';
import { alignIpv4Cidr } from '../vpc-cidrs.js';
import {
  customerGatewayIdSchema,
  ipv4CidrSchema,
  ipv6CidrSchema,
  nameSchema,
  tagsSchema,
  transitGatewayIdSchema,
  virtualPrivateGatewayIdSchema,
} from '../vpc-ids.js';
import { OUTSIDE_IP_ADDRESS_TYPES, TUNNEL_BANDWIDTHS } from './vpn-connections-service.js';

const MAX_STATIC_ROUTES = 50;
const TUNNEL_COUNT = 2;
const ENCRYPTION_ALGORITHMS = ['AES128', 'AES256', 'AES128-GCM-16', 'AES256-GCM-16'];
const INTEGRITY_ALGORITHMS = ['SHA1', 'SHA2-256', 'SHA2-384', 'SHA2-512'];

const networkCidrSchema = z.union([ipv4CidrSchema, ipv6CidrSchema]);
const seconds = z.number().int().positive();

/** At least one value: an empty list would mean "EC2's default", which the forms never send. */
function someOf(values: readonly string[]) {
  return z.array(z.enum(values)).min(1);
}

/** The emulator takes any log group and format. */
const tunnelLogSchema = z.object({
  logGroupArn: z
    .string()
    .regex(/^arn:[\w-]+:logs:[\w-]+:\d{12}:log-group:.+$/, 'Expected the ARN of a log group'),
  outputFormat: z.enum(['json', 'text']),
});

/** The emulator checks the ranges that depend on each other, such as the rekey margin. */
export const tunnelSettingsSchema = z.object({
  insideCidr: networkCidrSchema.optional(),
  preSharedKey: z
    .string()
    .regex(
      /^[A-Za-z1-9._][\w.]{7,63}$/,
      'Expected 8 to 64 letters, digits, "." and "_", not starting with 0',
    )
    .optional(),
  phase1EncryptionAlgorithms: someOf(ENCRYPTION_ALGORITHMS).optional(),
  phase2EncryptionAlgorithms: someOf(ENCRYPTION_ALGORITHMS).optional(),
  phase1IntegrityAlgorithms: someOf(INTEGRITY_ALGORITHMS).optional(),
  phase2IntegrityAlgorithms: someOf(INTEGRITY_ALGORITHMS).optional(),
  phase1DhGroupNumbers: z.array(z.number().int()).min(1).optional(),
  phase2DhGroupNumbers: z.array(z.number().int()).min(1).optional(),
  ikeVersions: someOf(['ikev1', 'ikev2']).optional(),
  phase1LifetimeSeconds: seconds.optional(),
  phase2LifetimeSeconds: seconds.optional(),
  rekeyMarginTimeSeconds: seconds.optional(),
  rekeyFuzzPercentage: z.number().int().min(0).max(100).optional(),
  replayWindowSize: z.number().int().min(64).max(2048).optional(),
  dpdTimeoutSeconds: seconds.optional(),
  dpdTimeoutAction: z.enum(['clear', 'none', 'restart']).optional(),
  startupAction: z.enum(['add', 'start']).optional(),
  enableLifecycleControl: z.boolean().optional(),
  activityLog: tunnelLogSchema.nullable().optional(),
  bgpLog: tunnelLogSchema.nullable().optional(),
});

const tunnelLogChangeSchema = tunnelLogSchema.partial().nullable().optional();

/** A log that is on can change its log group or its format alone. */
export const tunnelChangeSchema = tunnelSettingsSchema.extend({
  activityLog: tunnelLogChangeSchema,
  bgpLog: tunnelLogChangeSchema,
});

const networkCidrsSchema = z.object({
  localNetworkCidr: networkCidrSchema,
  remoteNetworkCidr: networkCidrSchema,
});

const tunnelBandwidthSchema = z.enum(TUNNEL_BANDWIDTHS);
export const connectionOptionsSchema = changesSchema({
  ...networkCidrsSchema.shape,
  tunnelBandwidth: tunnelBandwidthSchema,
});

export const staticRoutesSchema = z.object({
  cidrBlocks: z.array(ipv4CidrSchema.transform(alignIpv4Cidr)).max(MAX_STATIC_ROUTES),
  /** The prefixes that the page showed when it opened. */
  previousCidrBlocks: z.array(z.string()),
});

export const createVpnConnectionSchema = networkCidrsSchema.partial().extend({
  name: nameSchema.optional(),
  target: z.union([
    z.strictObject({ virtualPrivateGatewayId: virtualPrivateGatewayIdSchema }),
    z.strictObject({ transitGatewayId: transitGatewayIdSchema }),
  ]),
  customerGateway: z.union([
    z.strictObject({ id: customerGatewayIdSchema }),
    customerGatewaySettingsSchema,
  ]),
  staticRoutesOnly: z.boolean(),
  staticRoutes: z.array(ipv4CidrSchema).max(MAX_STATIC_ROUTES).default([]),
  insideIpVersion: z.enum(['ipv4', 'ipv6']).default('ipv4'),
  outsideIpAddressType: z.enum(OUTSIDE_IP_ADDRESS_TYPES).default('PublicIpv4'),
  tunnelBandwidth: tunnelBandwidthSchema.default('standard'),
  enableAcceleration: z.boolean().default(false),
  tunnels: z.array(tunnelSettingsSchema).max(TUNNEL_COUNT).default([]),
  tags: tagsSchema.default([]),
});
