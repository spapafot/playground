import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import {
  type EventBridgeService,
  isDefaultEventBus,
  isFifoQueueArn,
  TARGET_ID_PATTERN,
  targetKindFromArn,
} from './eventbridge-service.js';

const MAX_EVENT_BUS_NAME_LENGTH = 256;
const MAX_RULE_NAME_LENGTH = 64;
const MAX_DESCRIPTION_LENGTH = 512;
const MAX_EVENT_PATTERN_LENGTH = 4096;
const MAX_SCHEDULE_EXPRESSION_LENGTH = 256;
const MAX_TARGETS = 5;
const MAX_ARN_LENGTH = 1600;
const MAX_MESSAGE_GROUP_ID_LENGTH = 128;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_EVENT_ENTRIES = 10;
const MAX_EVENT_SOURCE_LENGTH = 256;
const MAX_DETAIL_TYPE_LENGTH = 128;
const RESERVED_SOURCE_PREFIX = 'aws.';
const RESERVED_TAG_PREFIX = 'aws:';

const NAME_CHARACTERS = /^[A-Za-z0-9._-]+$/;

function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

const tagsSchema = z.record(
  z
    .string()
    .min(1)
    .max(MAX_TAG_KEY_LENGTH)
    .refine((key) => !key.startsWith(RESERVED_TAG_PREFIX), 'Tag keys cannot start with "aws:"'),
  z.string().max(MAX_TAG_VALUE_LENGTH),
);

const createEventBusSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(MAX_EVENT_BUS_NAME_LENGTH)
    .regex(NAME_CHARACTERS, 'Event bus names use letters, numbers, ., - and _')
    .refine((name) => !isDefaultEventBus(name), 'The name "default" is reserved')
    .refine((name) => !name.startsWith(RESERVED_SOURCE_PREFIX), 'Names cannot start with "aws."'),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  tags: tagsSchema.optional(),
});

const replaceTagsSchema = z.object({ tags: tagsSchema });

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

const putEventsSchema = z.object({
  entries: z
    .array(
      z.object({
        eventBusName: z.string().min(1),
        source: z
          .string()
          .min(1)
          .max(MAX_EVENT_SOURCE_LENGTH)
          .refine(
            (source) => !source.startsWith(RESERVED_SOURCE_PREFIX),
            'Event sources cannot start with "aws."',
          ),
        detailType: z.string().min(1).max(MAX_DETAIL_TYPE_LENGTH),
        detail: z.string().refine(isJsonObject, 'The event detail must be a JSON object'),
        resources: z.array(z.string().min(1)).optional(),
      }),
    )
    .min(1)
    .max(MAX_EVENT_ENTRIES),
});

const testEventPatternSchema = z.object({
  eventPattern: z.string().min(1).max(MAX_EVENT_PATTERN_LENGTH),
  event: z.record(z.string(), z.unknown()),
});

function validationError(message: string) {
  return { error: { code: 'ValidationException', message } };
}

export function createEventBridgeRoutes(service: EventBridgeService) {
  return new Hono()
    .get('/buses', async (context) => context.json({ eventBuses: await service.listEventBuses() }))
    .post('/buses', validate('json', createEventBusSchema), async (context) => {
      const arn = await service.createEventBus(context.req.valid('json'));
      return context.json({ arn }, 201);
    })
    .get('/buses/:bus', async (context) =>
      context.json({ eventBus: await service.getEventBus(context.req.param('bus')) }),
    )
    .delete('/buses/:bus', async (context) => {
      const eventBusName = context.req.param('bus');
      if (isDefaultEventBus(eventBusName)) {
        return context.json(validationError("The default event bus can't be deleted."), 400);
      }
      await service.deleteEventBus(eventBusName);
      return context.body(null, 204);
    })
    .put('/buses/:bus/tags', validate('json', replaceTagsSchema), async (context) => {
      await service.setEventBusTags(context.req.param('bus'), context.req.valid('json').tags);
      return context.body(null, 204);
    })
    .get('/buses/:bus/rules', async (context) =>
      context.json({ rules: await service.listRules(context.req.param('bus')) }),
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
      return context.json(await service.createRule(eventBusName, input), 201);
    })
    .get('/buses/:bus/rules/:rule', async (context) =>
      context.json({
        rule: await service.getRule(context.req.param('bus'), context.req.param('rule')),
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
      const arn = await service.updateRule(eventBusName, context.req.param('rule'), input);
      return context.json({ arn });
    })
    .delete('/buses/:bus/rules/:rule', async (context) => {
      await service.deleteRule(context.req.param('bus'), context.req.param('rule'));
      return context.body(null, 204);
    })
    .post('/buses/:bus/rules/:rule/enable', async (context) => {
      await service.enableRule(context.req.param('bus'), context.req.param('rule'));
      return context.body(null, 204);
    })
    .post('/buses/:bus/rules/:rule/disable', async (context) => {
      await service.disableRule(context.req.param('bus'), context.req.param('rule'));
      return context.body(null, 204);
    })
    .put('/buses/:bus/rules/:rule/tags', validate('json', replaceTagsSchema), async (context) => {
      await service.setRuleTags(
        context.req.param('bus'),
        context.req.param('rule'),
        context.req.valid('json').tags,
      );
      return context.body(null, 204);
    })
    .post('/events', validate('json', putEventsSchema), async (context) =>
      context.json(await service.putEvents(context.req.valid('json').entries)),
    )
    .post('/test-event-pattern', validate('json', testEventPatternSchema), async (context) => {
      const { eventPattern, event } = context.req.valid('json');
      return context.json({ matches: await service.testEventPattern(eventPattern, event) });
    });
}
