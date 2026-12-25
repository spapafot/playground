import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { editBody } from '../../shared/edit-body.js';
import { isDefaultEventBus } from '../buses/bus-service.js';
import type { EventBridgeAreaRoutes } from '../eventbridge-context.js';
import {
  isJsonObject,
  loadedTagsSchema,
  MAX_DESCRIPTION_LENGTH,
  MAX_EVENT_PATTERN_LENGTH,
  NAME_CHARACTERS,
  replaceTagsSchema,
  tagsSchema,
  validationError,
} from '../schemas.js';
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
import { loadedRuleTargetSchema, ruleTargetSchema } from './rule-target.js';
import { MAX_TARGETS } from './target-changes.js';

const MAX_RULE_NAME_LENGTH = 64;
const MAX_SCHEDULE_EXPRESSION_LENGTH = 256;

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
    .array(ruleTargetSchema)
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
const updateRuleSchema = editBody(
  ruleFields,
  z.object({
    description: z.string().optional(),
    state: ruleFields.state,
    eventPattern: z.string().optional(),
    scheduleExpression: z.string().optional(),
    targets: z.array(loadedRuleTargetSchema),
    tags: loadedTagsSchema.optional(),
  }),
).refine(hasExactlyOneTrigger, EXACTLY_ONE_TRIGGER);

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
      const { loaded, ...edited } = context.req.valid('json');
      if (edited.scheduleExpression && !isDefaultEventBus(eventBusName)) {
        return context.json(
          validationError('Schedule rules are only available on the default event bus.'),
          400,
        );
      }
      const ruleName = context.req.param('rule');
      const arn = await updateRule(eventbridge, eventBusName, ruleName, edited, loaded);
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
        context.req.valid('json'),
      );
      return context.body(null, 204);
    });
