import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { tagListSchema } from './network-security-helpers.js';
import { createRelatedResourcesService } from './related-resources-service.js';
import { createSecurityGroupsService } from './security-groups-service.js';
import { createStaleRulesService } from './stale-rules-service.js';
import { toStoredCidr } from './stored-cidr.js';
import { createVpcAssociationsService } from './vpc-associations-service.js';

const GROUP_ID_PATTERN = /^sg-[0-9a-f]+$/;
const RULE_ID_PATTERN = /^sgr-[0-9a-f]+$/;
const VPC_ID_PATTERN = /^vpc-[0-9a-f]+$/;
/** '-1' for all traffic, a protocol name, or a protocol number from 0 to 255. */
const PROTOCOL_PATTERN = /^(-1|tcp|udp|icmp|icmpv6|\d{1,3})$/;
const MAX_PORT = 65535;
const MIN_PORT = -1;
// EC2 limits: group names and descriptions up to 255 characters, and in each direction 60 rules
// for IPv4 and 60 for IPv6. EC2 counts them itself, since a group as the source counts for both.
const MAX_TEXT_LENGTH = 255;
const MAX_RULES = 120;
const RESERVED_NAME_PREFIX = 'sg-';

const groupParam = z.object({
  groupId: z.string().regex(GROUP_ID_PATTERN, 'Expected a security group ID such as sg-0abc'),
});

const vpcIdSchema = z.string().regex(VPC_ID_PATTERN, 'Expected a VPC ID such as vpc-0abc');

const associationParam = groupParam.extend({ vpcId: vpcIdSchema });

const port = z.number().int().min(MIN_PORT).max(MAX_PORT).nullable();

/** In the form that EC2 stores, so that a preview and the check for changes see the saved rule. */
const cidrSchema = z.string().min(1).transform(toStoredCidr);

const ruleSchema = z
  .object({
    ruleId: z.string().regex(RULE_ID_PATTERN).optional(),
    ipProtocol: z.string().regex(PROTOCOL_PATTERN, 'Expected -1, tcp, udp, icmp or a number'),
    fromPort: port,
    toPort: port,
    cidrIpv4: cidrSchema.optional(),
    cidrIpv6: cidrSchema.optional(),
    prefixListId: z.string().min(1).optional(),
    referencedGroupId: z.string().regex(GROUP_ID_PATTERN).optional(),
    description: z.string().max(MAX_TEXT_LENGTH).optional(),
  })
  .refine(
    (rule) =>
      [rule.cidrIpv4, rule.cidrIpv6, rule.prefixListId, rule.referencedGroupId].filter(Boolean)
        .length === 1,
    { message: 'A rule needs exactly one source or destination' },
  );

const rulesSchema = z.array(ruleSchema).max(MAX_RULES, {
  message: 'A security group can have up to 60 rules for IPv4 and 60 for IPv6 in each direction',
});

/** The rules that the editor started from, as the API answered them. */
const loadedRulesSchema = z.array(
  z.object({
    ruleId: z.string().regex(RULE_ID_PATTERN),
    ipProtocol: z.string(),
    fromPort: z.number().nullable(),
    toPort: z.number().nullable(),
    cidrIpv4: z.string().nullish(),
    cidrIpv6: z.string().nullish(),
    prefixListId: z.string().nullish(),
    referencedGroupId: z.string().nullish(),
    description: z.string().nullish(),
  }),
);

const saveRulesSchema = z.object({ rules: rulesSchema, loaded: loadedRulesSchema });

const direction = z.enum(['inbound', 'outbound']);

const previewRulesSchema = saveRulesSchema.extend({ direction });

const revokeRulesSchema = z.object({
  direction,
  ruleIds: z.array(z.string().regex(RULE_ID_PATTERN)).min(1),
});

const vpcSchema = z.object({ vpcId: vpcIdSchema });

const createSchema = z.object({
  groupName: z
    .string()
    .trim()
    .min(1)
    .max(MAX_TEXT_LENGTH)
    .refine((name) => !name.toLowerCase().startsWith(RESERVED_NAME_PREFIX), {
      message: "Names can't start with sg-",
    }),
  description: z.string().min(1).max(MAX_TEXT_LENGTH),
  vpcId: z.string().regex(VPC_ID_PATTERN).optional(),
  inboundRules: rulesSchema.default([]),
  outboundRules: rulesSchema.default([]),
  tags: tagListSchema,
});

export function createSecurityGroupsRoutes(clients: Ec2Context) {
  const service = createSecurityGroupsService(clients.ec2);
  const staleRules = createStaleRulesService(clients.ec2);
  const vpcAssociations = createVpcAssociationsService(clients.ec2);
  const relatedResources = createRelatedResourcesService(clients);
  return new Hono()
    .get('/', async (context) =>
      context.json({ securityGroups: await service.listSecurityGroups() }),
    )
    .get('/prefix-lists', async (context) =>
      context.json({ prefixLists: await service.listPrefixLists() }),
    )
    .get('/rules', async (context) =>
      context.json({ securityGroupRules: await service.listAllRules() }),
    )
    .get('/stale-rules', validate('query', vpcSchema), async (context) =>
      context.json({
        staleRules: await staleRules.listStaleRules(context.req.valid('query').vpcId),
      }),
    )
    .post('/', validate('json', createSchema), async (context) => {
      const securityGroup = await service.createSecurityGroup(context.req.valid('json'));
      return context.json({ securityGroup }, 201);
    })
    .get('/:groupId', validate('param', groupParam), async (context) =>
      context.json({
        securityGroup: await service.getSecurityGroup(context.req.valid('param').groupId),
      }),
    )
    .put(
      '/:groupId/inbound-rules',
      validate('param', groupParam),
      validate('json', saveRulesSchema),
      async (context) => {
        const { groupId } = context.req.valid('param');
        const { rules, loaded } = context.req.valid('json');
        await service.saveRules(groupId, 'inbound', rules, loaded);
        return context.body(null, 204);
      },
    )
    .put(
      '/:groupId/outbound-rules',
      validate('param', groupParam),
      validate('json', saveRulesSchema),
      async (context) => {
        const { groupId } = context.req.valid('param');
        const { rules, loaded } = context.req.valid('json');
        await service.saveRules(groupId, 'outbound', rules, loaded);
        return context.body(null, 204);
      },
    )
    .post(
      '/:groupId/rule-changes',
      validate('param', groupParam),
      validate('json', previewRulesSchema),
      async (context) => {
        const { direction, rules, loaded } = context.req.valid('json');
        const { groupId } = context.req.valid('param');
        return context.json({
          ruleChanges: await service.previewRules(groupId, direction, rules, loaded),
        });
      },
    )
    .post(
      '/:groupId/revoke-rules',
      validate('param', groupParam),
      validate('json', revokeRulesSchema),
      async (context) => {
        const { direction, ruleIds } = context.req.valid('json');
        await staleRules.revokeRules(context.req.valid('param').groupId, direction, ruleIds);
        return context.body(null, 204);
      },
    )
    .get('/:groupId/related-resources', validate('param', groupParam), async (context) =>
      context.json({
        relatedResources: await relatedResources.listRelatedResources(
          context.req.valid('param').groupId,
        ),
      }),
    )
    .get('/:groupId/vpc-associations', validate('param', groupParam), async (context) =>
      context.json({
        vpcAssociations: await vpcAssociations.listVpcAssociations(
          context.req.valid('param').groupId,
        ),
      }),
    )
    .post(
      '/:groupId/vpc-associations',
      validate('param', groupParam),
      validate('json', vpcSchema),
      async (context) => {
        const vpcAssociation = await vpcAssociations.associateVpc(
          context.req.valid('param').groupId,
          context.req.valid('json').vpcId,
        );
        return context.json({ vpcAssociation }, 201);
      },
    )
    .delete(
      '/:groupId/vpc-associations/:vpcId',
      validate('param', associationParam),
      async (context) => {
        const { groupId, vpcId } = context.req.valid('param');
        await vpcAssociations.disassociateVpc(groupId, vpcId);
        return context.body(null, 204);
      },
    )
    .delete('/:groupId', validate('param', groupParam), async (context) => {
      await service.deleteSecurityGroup(context.req.valid('param').groupId);
      return context.body(null, 204);
    });
}
