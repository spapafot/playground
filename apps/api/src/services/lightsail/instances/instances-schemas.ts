import { z } from 'zod';
import { resourceNameSchema, tagsInputSchema } from '../lightsail-schemas.js';

// The console creates up to 20 instances at once (convention: the field's limit was not captured)
const MAX_INSTANCES_PER_CREATE = 20;
// The same limit as EC2 user data
const MAX_LAUNCH_SCRIPT_LENGTH = 16_384;
const MAX_FIREWALL_RULES = 100;
const MAX_SOURCES_PER_RULE = 50;
const MAX_PORT = 65_535;
const MAX_ICMP_VALUE = 255;
const ALL_ICMP_VALUES = -1;
const ZONE_PATTERN = /^[a-z]{2}(-[a-z]+)+-\d[a-z]$/;
const CATALOG_ID_PATTERN = /^[a-z0-9][a-z0-9_.-]*$/;
/** Automatic snapshots run at a whole hour in UTC ("must be in HH:00 format"). */
export const SNAPSHOT_TIME_PATTERN = /^([01]\d|2[0-3]):00$/;
const IPV4_OCTET = '(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const IPV4_CIDR = new RegExp(`^${IPV4_OCTET}(\\.${IPV4_OCTET}){3}(\\/(3[0-2]|[12]?\\d))?$`);
const IPV6_CIDR = /^[0-9A-Fa-f]{0,4}(:[0-9A-Fa-f]{0,4}){2,7}(\/(12[0-8]|1[01]\d|[1-9]?\d))?$/;

export const snapshotTimeSchema = z
  .string()
  .regex(SNAPSHOT_TIME_PATTERN, 'Use a whole hour in UTC, for example 06:00');

const catalogIdSchema = z.string().regex(CATALOG_ID_PATTERN, 'Not a Lightsail catalog id');

export const createInstancesSchema = z
  .object({
    instanceNames: z
      .array(resourceNameSchema)
      .min(1)
      .max(MAX_INSTANCES_PER_CREATE)
      .refine((names) => new Set(names).size === names.length, {
        message: 'Instance names must be unique',
      }),
    availabilityZone: z.string().regex(ZONE_PATTERN, 'Not an Availability Zone'),
    bundleId: catalogIdSchema,
    blueprintId: catalogIdSchema.optional(),
    instanceSnapshotName: resourceNameSchema.optional(),
    keyPairName: resourceNameSchema.optional(),
    userData: z.string().max(MAX_LAUNCH_SCRIPT_LENGTH).optional(),
    tags: tagsInputSchema.default([]),
    automaticSnapshots: z.boolean().default(false),
    snapshotTimeOfDay: snapshotTimeSchema.optional(),
  })
  .refine((input) => Boolean(input.blueprintId) !== Boolean(input.instanceSnapshotName), {
    message: 'Give either a blueprint or an instance snapshot',
    path: ['blueprintId'],
  });

const ipv4CidrSchema = z.string().regex(IPV4_CIDR, 'Enter an IPv4 address or CIDR block');
const ipv6CidrSchema = z.string().regex(IPV6_CIDR, 'Enter an IPv6 address or CIDR block');

export const firewallRuleSchema = z
  .object({
    protocol: z.enum(['tcp', 'udp', 'all', 'icmp', 'icmpv6']),
    fromPort: z.number().int().min(ALL_ICMP_VALUES).max(MAX_PORT),
    toPort: z.number().int().min(ALL_ICMP_VALUES).max(MAX_PORT),
    cidrs: z.array(ipv4CidrSchema).max(MAX_SOURCES_PER_RULE).default([]),
    ipv6Cidrs: z.array(ipv6CidrSchema).max(MAX_SOURCES_PER_RULE).default([]),
    cidrListAliases: z.array(z.literal('lightsail-connect')).max(1).default([]),
  })
  .superRefine((rule, issues) => {
    const isIcmp = rule.protocol === 'icmp' || rule.protocol === 'icmpv6';
    if (isIcmp && (rule.fromPort > MAX_ICMP_VALUE || rule.toPort > MAX_ICMP_VALUE)) {
      issues.addIssue({ code: 'custom', message: 'ICMP types and codes run from -1 to 255' });
    }
    if (!isIcmp && (rule.fromPort < 0 || rule.toPort < 0 || rule.fromPort > rule.toPort)) {
      issues.addIssue({ code: 'custom', message: 'Use a port range from 0 to 65535, low to high' });
    }
    if (rule.protocol === 'icmp' && rule.ipv6Cidrs.length > 0) {
      issues.addIssue({ code: 'custom', message: 'ICMP rules take IPv4 sources only' });
    }
    if (rule.protocol === 'icmpv6' && rule.cidrs.length > 0) {
      issues.addIssue({ code: 'custom', message: 'ICMPv6 rules take IPv6 sources only' });
    }
    if (rule.cidrs.length + rule.ipv6Cidrs.length + rule.cidrListAliases.length === 0) {
      issues.addIssue({ code: 'custom', message: 'A rule needs at least one source' });
    }
  });

/** A rule as the GET route answered it. */
const loadedFirewallRuleSchema = z.object({
  protocol: z.string(),
  fromPort: z.number(),
  toPort: z.number(),
  cidrs: z.array(z.string()),
  ipv6Cidrs: z.array(z.string()),
  cidrListAliases: z.array(z.string()),
});

export const putPortsSchema = z.object({
  ports: z.array(firewallRuleSchema).max(MAX_FIREWALL_RULES),
  /** The rules that the form was opened with. */
  loaded: z.array(loadedFirewallRuleSchema).optional(),
});

export const autoSnapshotSchema = z.object({
  enabled: z.boolean(),
  snapshotTimeOfDay: snapshotTimeSchema.optional(),
});

export const deleteInstanceQuerySchema = z.object({
  forceDeleteAddOns: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

export const createInstanceSnapshotSchema = z.object({
  snapshotName: resourceNameSchema,
  tags: tagsInputSchema.default([]),
});
