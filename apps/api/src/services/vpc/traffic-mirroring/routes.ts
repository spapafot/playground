import {
  TrafficDirection,
  TrafficMirrorRuleAction,
  TrafficMirrorTargetType,
} from '@aws-sdk/client-ec2';
import { type Context, Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { changesSchema } from '../changes-schema.js';
import type { VpcContext } from '../vpc-context.js';
import {
  ipv4CidrSchema,
  ipv6CidrSchema,
  nameSchema,
  networkInterfaceIdSchema,
  tagsSchema,
  trafficMirrorFilterIdSchema,
  trafficMirrorFilterRuleIdSchema,
  trafficMirrorSessionIdSchema,
  trafficMirrorTargetIdSchema,
  vpcEndpointIdSchema,
} from '../vpc-ids.js';
import {
  canHavePorts,
  createMirrorRule,
  createTrafficMirrorFilter,
  deleteMirrorRule,
  deleteTrafficMirrorFilter,
  getTrafficMirrorFilter,
  listTrafficMirrorFilters,
  type MirrorRuleSettings,
  setMirrorsAmazonDns,
  updateMirrorRule,
} from './filters-service.js';
import {
  createTrafficMirrorSession,
  deleteTrafficMirrorSession,
  getTrafficMirrorSession,
  listTrafficMirrorSessions,
  updateTrafficMirrorSession,
} from './sessions-service.js';
import {
  createTrafficMirrorTarget,
  deleteTrafficMirrorTarget,
  getTrafficMirrorTarget,
  listTrafficMirrorTargets,
} from './targets-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
/** The highest number of a session and of a filter rule. */
const MAX_ORDER_NUMBER = 32_766;
const MAX_VIRTUAL_NETWORK_ID = 16_777_215;
const MAX_PACKET_LENGTH = 8_500;
const MAX_PROTOCOL_NUMBER = 255;
const MAX_PORT = 65_535;
// EC2 limits most descriptions to 255 characters
const MAX_DESCRIPTION_LENGTH = 255;

const targetParam = z.object({ trafficMirrorTargetId: trafficMirrorTargetIdSchema });
const filterParam = z.object({ trafficMirrorFilterId: trafficMirrorFilterIdSchema });
const ruleParam = filterParam.extend({ ruleId: trafficMirrorFilterRuleIdSchema });
const sessionParam = z.object({ trafficMirrorSessionId: trafficMirrorSessionIdSchema });

const descriptionSchema = z.string().trim().max(MAX_DESCRIPTION_LENGTH);
const nullableDescriptionSchema = descriptionSchema
  .transform((description) => description || null)
  .nullable();
const orderNumberSchema = z.number().int().min(1).max(MAX_ORDER_NUMBER);
const nameAndTags = { name: nameSchema.optional(), tags: tagsSchema.default([]) };

const targetFields = { ...nameAndTags, description: descriptionSchema.optional() };
const createTargetSchema = z.discriminatedUnion('targetType', [
  z.object({
    ...targetFields,
    targetType: z.literal(TrafficMirrorTargetType.network_interface),
    resourceId: networkInterfaceIdSchema,
  }),
  z.object({
    ...targetFields,
    targetType: z.literal(TrafficMirrorTargetType.network_load_balancer),
    resourceId: z
      .string()
      .regex(/^arn:[^:]+:elasticloadbalancing:/, 'Expected a load balancer ARN'),
  }),
  z.object({
    ...targetFields,
    targetType: z.literal(TrafficMirrorTargetType.gateway_load_balancer_endpoint),
    resourceId: vpcEndpointIdSchema,
  }),
]);

const portSchema = z.number().int().min(0).max(MAX_PORT);
const portRangeSchema = z
  .object({ from: portSchema, to: portSchema })
  .refine(({ from, to }) => from <= to, 'The first port cannot be above the last')
  .nullable();
const cidrSchema = z.union([ipv4CidrSchema, ipv6CidrSchema]);
const ruleFields = {
  ruleNumber: orderNumberSchema,
  ruleAction: z.enum(TrafficMirrorRuleAction),
  protocol: z.number().int().min(0).max(MAX_PROTOCOL_NUMBER).nullable(),
  sourcePortRange: portRangeSchema,
  destinationPortRange: portRangeSchema,
  sourceCidrBlock: cidrSchema,
  destinationCidrBlock: cidrSchema,
  description: nullableDescriptionSchema,
};
const PORTS_NEED_PROTOCOL = 'Ports need the protocol TCP or UDP';

/** Without a protocol, a change is for a rule that has one already. */
function hasProtocolForPorts(rule: Partial<MirrorRuleSettings>): boolean {
  return (
    rule.protocol === undefined ||
    canHavePorts(rule.protocol) ||
    (!rule.sourcePortRange && !rule.destinationPortRange)
  );
}

const ruleSchema = z
  .object({
    ...ruleFields,
    protocol: ruleFields.protocol.default(null),
    sourcePortRange: portRangeSchema.default(null),
    destinationPortRange: portRangeSchema.default(null),
    description: nullableDescriptionSchema.default(null),
  })
  .refine(hasProtocolForPorts, PORTS_NEED_PROTOCOL);
const updateRuleSchema = changesSchema(ruleFields).refine(hasProtocolForPorts, PORTS_NEED_PROTOCOL);
const createRuleSchema = z.object({ direction: z.enum(TrafficDirection), rule: ruleSchema });
const createFilterSchema = z.object({
  ...nameAndTags,
  description: descriptionSchema.optional(),
  mirrorsAmazonDns: z.boolean().default(false),
  inboundRules: z.array(ruleSchema).default([]),
  outboundRules: z.array(ruleSchema).default([]),
});
const updateFilterSchema = z.object({ mirrorsAmazonDns: z.boolean() });

const sessionSettings = {
  trafficMirrorTargetId: trafficMirrorTargetIdSchema,
  trafficMirrorFilterId: trafficMirrorFilterIdSchema,
  sessionNumber: orderNumberSchema,
  virtualNetworkId: z.number().int().min(0).max(MAX_VIRTUAL_NETWORK_ID).nullable(),
  packetLength: z.number().int().min(1).max(MAX_PACKET_LENGTH).nullable(),
  description: nullableDescriptionSchema,
};
const updateSessionSchema = changesSchema(sessionSettings);
const createSessionSchema = z.object({
  ...nameAndTags,
  ...sessionSettings,
  virtualNetworkId: sessionSettings.virtualNetworkId.default(null),
  packetLength: sessionSettings.packetLength.default(null),
  description: nullableDescriptionSchema.default(null),
  networkInterfaceId: networkInterfaceIdSchema,
});

function noContent(request: Context) {
  return request.body(null, HTTP_NO_CONTENT);
}

/** /api/vpc/traffic-mirror-targets */
export function createTrafficMirrorTargetsRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({ trafficMirrorTargets: await listTrafficMirrorTargets(context.ec2()) }),
    )
    .post('/', validate('json', createTargetSchema), async (request) => {
      const trafficMirrorTarget = await createTrafficMirrorTarget(
        { ec2: context.ec2(), elbv2: context.elbv2() },
        request.req.valid('json'),
      );
      return request.json({ trafficMirrorTarget }, HTTP_CREATED);
    })
    .get('/:trafficMirrorTargetId', validate('param', targetParam), async (request) =>
      request.json({
        trafficMirrorTarget: await getTrafficMirrorTarget(
          context.ec2(),
          request.req.valid('param').trafficMirrorTargetId,
        ),
      }),
    )
    .delete('/:trafficMirrorTargetId', validate('param', targetParam), async (request) => {
      await deleteTrafficMirrorTarget(
        context.ec2(),
        request.req.valid('param').trafficMirrorTargetId,
      );
      return noContent(request);
    });
}

/** /api/vpc/traffic-mirror-filters, with the rules of one filter below it. */
export function createTrafficMirrorFiltersRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({ trafficMirrorFilters: await listTrafficMirrorFilters(context.ec2()) }),
    )
    .post('/', validate('json', createFilterSchema), async (request) => {
      const trafficMirrorFilter = await createTrafficMirrorFilter(
        context.ec2(),
        request.req.valid('json'),
      );
      return request.json({ trafficMirrorFilter }, HTTP_CREATED);
    })
    .get('/:trafficMirrorFilterId', validate('param', filterParam), async (request) =>
      request.json({
        trafficMirrorFilter: await getTrafficMirrorFilter(
          context.ec2(),
          request.req.valid('param').trafficMirrorFilterId,
        ),
      }),
    )
    .patch(
      '/:trafficMirrorFilterId',
      validate('param', filterParam),
      validate('json', updateFilterSchema),
      async (request) => {
        await setMirrorsAmazonDns(
          context.ec2(),
          request.req.valid('param').trafficMirrorFilterId,
          request.req.valid('json').mirrorsAmazonDns,
        );
        return noContent(request);
      },
    )
    .delete('/:trafficMirrorFilterId', validate('param', filterParam), async (request) => {
      await deleteTrafficMirrorFilter(
        context.ec2(),
        request.req.valid('param').trafficMirrorFilterId,
      );
      return noContent(request);
    })
    .post(
      '/:trafficMirrorFilterId/rules',
      validate('param', filterParam),
      validate('json', createRuleSchema),
      async (request) => {
        const { direction, rule } = request.req.valid('json');
        const created = await createMirrorRule(
          context.ec2(),
          request.req.valid('param').trafficMirrorFilterId,
          direction,
          rule,
        );
        return request.json({ rule: created }, HTTP_CREATED);
      },
    )
    .patch(
      '/:trafficMirrorFilterId/rules/:ruleId',
      validate('param', ruleParam),
      validate('json', updateRuleSchema),
      async (request) => {
        await updateMirrorRule(
          context.ec2(),
          request.req.valid('param').ruleId,
          request.req.valid('json'),
        );
        return noContent(request);
      },
    )
    .delete(
      '/:trafficMirrorFilterId/rules/:ruleId',
      validate('param', ruleParam),
      async (request) => {
        await deleteMirrorRule(context.ec2(), request.req.valid('param').ruleId);
        return noContent(request);
      },
    );
}

/** /api/vpc/traffic-mirror-sessions */
export function createTrafficMirrorSessionsRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({ trafficMirrorSessions: await listTrafficMirrorSessions(context.ec2()) }),
    )
    .post('/', validate('json', createSessionSchema), async (request) => {
      const trafficMirrorSession = await createTrafficMirrorSession(
        context.ec2(),
        request.req.valid('json'),
      );
      return request.json({ trafficMirrorSession }, HTTP_CREATED);
    })
    .get('/:trafficMirrorSessionId', validate('param', sessionParam), async (request) =>
      request.json({
        trafficMirrorSession: await getTrafficMirrorSession(
          context.ec2(),
          request.req.valid('param').trafficMirrorSessionId,
        ),
      }),
    )
    .patch(
      '/:trafficMirrorSessionId',
      validate('param', sessionParam),
      validate('json', updateSessionSchema),
      async (request) => {
        await updateTrafficMirrorSession(
          context.ec2(),
          request.req.valid('param').trafficMirrorSessionId,
          request.req.valid('json'),
        );
        return noContent(request);
      },
    )
    .delete('/:trafficMirrorSessionId', validate('param', sessionParam), async (request) => {
      await deleteTrafficMirrorSession(
        context.ec2(),
        request.req.valid('param').trafficMirrorSessionId,
      );
      return noContent(request);
    });
}
