import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import {
  ipv4CidrSchema,
  ipv6CidrSchema,
  nameSchema,
  networkAclIdSchema,
  subnetIdSchema,
  tagsSchema,
  vpcIdSchema,
} from '../vpc-ids.js';
import {
  createNetworkAcl,
  deleteNetworkAcl,
  getNetworkAcl,
  listNetworkAclSummaries,
  MAX_RULE_NUMBER,
  saveRules,
  saveSubnetAssociations,
} from './network-acls-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_PORT = 65_535;
/** ICMP types and codes; -1 stands for all of them. */
const MIN_ICMP_VALUE = -1;
const MAX_ICMP_VALUE = 255;
/** AWS raises the quota of 20 rules in one direction up to 40. */
const MAX_RULES = 40;
const PROTOCOL_TCP = '6';
const PROTOCOL_UDP = '17';
const PROTOCOL_ICMP = '1';
const PROTOCOL_ICMPV6 = '58';
const PORT_PROTOCOLS = new Set([PROTOCOL_TCP, PROTOCOL_UDP]);
const ICMP_PROTOCOLS = new Set([PROTOCOL_ICMP, PROTOCOL_ICMPV6]);
const PROTOCOL_PATTERN = /^(-1|\d|[1-9]\d|1\d{2}|2[0-4]\d|25[0-5])$/;

const aclParam = z.object({ networkAclId: networkAclIdSchema });
const listQuery = z.object({ vpcId: vpcIdSchema.optional() });
const directionParam = aclParam.extend({ direction: z.enum(['inbound', 'outbound']) });

const createSchema = z.object({
  vpcId: vpcIdSchema,
  name: nameSchema.optional(),
  tags: tagsSchema.default([]),
});

const portSchema = z.int().min(0).max(MAX_PORT);
const icmpValueSchema = z.int().min(MIN_ICMP_VALUE).max(MAX_ICMP_VALUE);

const ruleSchema = z
  .object({
    ruleNumber: z.int().min(1).max(MAX_RULE_NUMBER),
    protocol: z.string().regex(PROTOCOL_PATTERN, 'Expected a protocol number, or -1 for all'),
    action: z.enum(['allow', 'deny']),
    cidrBlock: ipv4CidrSchema.nullable().default(null),
    ipv6CidrBlock: ipv6CidrSchema.nullable().default(null),
    portRange: z
      .object({ from: portSchema, to: portSchema })
      .refine(({ from, to }) => from <= to, 'The first port must not be above the last')
      .nullable()
      .default(null),
    icmp: z.object({ type: icmpValueSchema, code: icmpValueSchema }).nullable().default(null),
  })
  .refine((rule) => (rule.cidrBlock === null) !== (rule.ipv6CidrBlock === null), {
    path: ['cidrBlock'],
    message: 'Expected either an IPv4 or an IPv6 CIDR block',
  })
  .refine((rule) => PORT_PROTOCOLS.has(rule.protocol) === (rule.portRange !== null), {
    path: ['portRange'],
    message: 'TCP and UDP rules take a port range, and no other rule does',
  })
  .refine((rule) => ICMP_PROTOCOLS.has(rule.protocol) === (rule.icmp !== null), {
    path: ['icmp'],
    message: 'ICMP rules take a type and code, and no other rule does',
  });

const rulesSchema = z.object({
  rules: z
    .array(ruleSchema)
    .max(MAX_RULES)
    .refine(
      (rules) => new Set(rules.map((rule) => rule.ruleNumber)).size === rules.length,
      'Each rule needs its own number',
    ),
});

const associationsSchema = z.object({ subnetIds: z.array(subnetIdSchema) });

/** /api/vpc/network-acls. The two PUT routes take the whole wanted state and save the difference. */
export function createNetworkAclsRoutes(context: VpcContext) {
  return new Hono()
    .get('/', validate('query', listQuery), async (request) =>
      request.json({
        networkAcls: await listNetworkAclSummaries(context.ec2(), request.req.valid('query').vpcId),
      }),
    )
    .post('/', validate('json', createSchema), async (request) =>
      request.json(
        { networkAcl: await createNetworkAcl(context.ec2(), request.req.valid('json')) },
        HTTP_CREATED,
      ),
    )
    .get('/:networkAclId', validate('param', aclParam), async (request) =>
      request.json({
        networkAcl: await getNetworkAcl(context.ec2(), request.req.valid('param').networkAclId),
      }),
    )
    .put(
      '/:networkAclId/rules/:direction',
      validate('param', directionParam),
      validate('json', rulesSchema),
      async (request) => {
        const { networkAclId, direction } = request.req.valid('param');
        const { rules } = request.req.valid('json');
        await saveRules(context.ec2(), networkAclId, direction, rules);
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .put(
      '/:networkAclId/subnet-associations',
      validate('param', aclParam),
      validate('json', associationsSchema),
      async (request) => {
        await saveSubnetAssociations(
          context.ec2(),
          request.req.valid('param').networkAclId,
          request.req.valid('json').subnetIds,
        );
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .delete('/:networkAclId', validate('param', aclParam), async (request) => {
      await deleteNetworkAcl(context.ec2(), request.req.valid('param').networkAclId);
      return request.body(null, HTTP_NO_CONTENT);
    });
}
