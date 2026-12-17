import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { isDefaultEventBus } from '../buses/bus-service.js';
import type { EventBridgeAreaRoutes } from '../eventbridge-context.js';
import {
  isJsonObject,
  MAX_ARN_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_EVENT_PATTERN_LENGTH,
  NAME_CHARACTERS,
  replaceTagsSchema,
  tagsSchema,
  validationError,
} from '../schemas.js';
import { isFifoQueueArn, targetKindFromArn } from '../targets/target-kind.js';
import {
  createRule,
  deleteRule,
  disableRule,
  enableRule,
  getRule,
  listRules,
  setRuleTags,
  updateRule,
} from './rule-service.js';
import { TARGET_ID_PATTERN } from './rule-targets.js';

const MAX_RULE_NAME_LENGTH = 64;
const MAX_SCHEDULE_EXPRESSION_LENGTH = 256;
const MAX_TARGETS = 5;
const MAX_MESSAGE_GROUP_ID_LENGTH = 128;

const targetSchema = z
  .object({
    id: z
      .string()
      .regex(TARGET_ID_PATTERN, 'Target IDs use 1 to 64 of A-Z, a-z, 0-9, ., - and _')
      .optional(),
    arn: z.string().min(1).max(MAX_ARN_LENGTH).startsWith('arn:', 'Target ARNs start with "arn:"'),
    sqsMessageGroupId: z.string().min(1).max(MAX_MESSAGE_GROUP_ID_LENGTH).optional(),
    roleArn: z.string().min(1).max(MAX_ARN_LENGTH).optional(),
  })
  .superRefine((target, context) => {
    if (isFifoQueueArn(target.arn) && !target.sqsMessageGroupId) {
      context.addIssue({
        code: 'custom',
        path: ['sqsMessageGroupId'],
        message: 'FIFO queue targets need a message group ID',
      });
    }
    // The emulator, like AWS, needs a role to forward events to another bus
    if (targetKindFromArn(target.arn) === 'events' && !target.roleArn) {
      context.addIssue({
        code: 'custom',
        path: ['roleArn'],
        message: 'Event bus targets need an execution role ARN',
      });
    }
  });

const ruleFields = {
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  state: z.enum(['ENABLED', 'DISABLED']),
  eventPattern: z
    .string()
    .min(1)
    .max(MAX_EVENT_PATTERN_LENGTH)
    .refine(isJsonObject, 'The event pattern must be a JSON object')
    .optional(),
  scheduleExpression: z.string().min(1).max(MAX_SCHEDULE_EXPRESSION_LENGTH).optional(),
  targets: z
    .array(targetSchema)
    .min(1)
    .max(MAX_TARGETS)
    .refine((targets) => {
      const ids = targets.flatMap((target) => (target.id ? [target.id] : []));
      return new Set(ids).size === ids.length;
    }, 'Target IDs must be unique'),
  tags: tagsSchema.optional(),
};

function hasExactlyOneTrigger(rule: { eventPattern?: string; scheduleExpression?: string }) {
  return (rule.eventPattern === undefined) !== (rule.scheduleExpression === undefined);
}

const EXACTLY_ONE_TRIGGER = {
  message: 'Specify exactly one of eventPattern or scheduleExpression',
  path: ['eventPattern'],
};

// Zod cannot extend an object schema once it has a refinement, so both bodies refine separately
const updateRuleSchema = z.object(ruleFields).refine(hasExactlyOneTrigger, EXACTLY_ONE_TRIGGER);

const createRuleSchema = z
  .object({
    ...ruleFields,
    name: z
      .string()
      .min(1)
      .max(MAX_RULE_NAME_LENGTH)
      .regex(NAME_CHARACTERS, 'Rule names use letters, numbers, ., - and _'),
  })
  .refine(hasExactlyOneTrigger, EXACTLY_ONE_TRIGGER);

export const createRuleRoutes: EventBridgeAreaRoutes = (eventbridge) =>
  new Hono()
    .get('/buses/:bus/rules', async (context) =>
      context.json({ rules: await listRules(eventbridge, context.req.param('bus')) }),
    )
    .post('/buses/:bus/rules', validate('json', createRuleSchema), async (context) => {
      const eventBusName = context.req.param('bus');
      const input = context.req.valid('json');
      if (input.scheduleExpression && !isDefaultEventBus(eventBusName)) {
        return context.json(
          validationError('Schedule rules are only available on the default event bus.'),
          400,
        );
      }
      return context.json(await createRule(eventbridge, eventBusName, input), 201);
    })
    .get('/buses/:bus/rules/:rule', async (context) =>
      context.json({
        rule: await getRule(eventbridge, context.req.param('bus'), context.req.param('rule')),
      }),
    )
    .put('/buses/:bus/rules/:rule', validate('json', updateRuleSchema), async (context) => {
      const eventBusName = context.req.param('bus');
      const input = context.req.valid('json');
      if (input.scheduleExpression && !isDefaultEventBus(eventBusName)) {
        return context.json(
          validationError('Schedule rules are only available on the default event bus.'),
          400,
        );
      }
      const arn = await updateRule(eventbridge, eventBusName, context.req.param('rule'), input);
      return context.json({ arn });
    })
    .delete('/buses/:bus/rules/:rule', async (context) => {
      await deleteRule(eventbridge, context.req.param('bus'), context.req.param('rule'));
      return context.body(null, 204);
    })
    .post('/buses/:bus/rules/:rule/enable', async (context) => {
      await enableRule(eventbridge, context.req.param('bus'), context.req.param('rule'));
      return context.body(null, 204);
    })
    .post('/buses/:bus/rules/:rule/disable', async (context) => {
      await disableRule(eventbridge, context.req.param('bus'), context.req.param('rule'));
      return context.body(null, 204);
    })
    .put('/buses/:bus/rules/:rule/tags', validate('json', replaceTagsSchema), async (context) => {
      await setRuleTags(
        eventbridge,
        context.req.param('bus'),
        context.req.param('rule'),
        context.req.valid('json').tags,
      );
      return context.body(null, 204);
    });
