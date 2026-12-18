import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../../validation.js';
import { alarmName } from '../routes.js';
import type { MuteRulesService } from './mute-rules-service.js';

const MAX_NAME_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 1024;
/** The schedule's duration and time zone are each at most 50 characters. */
const MAX_SCHEDULE_FIELD_LENGTH = 50;
const MAX_TARGET_ALARMS = 100;
const SECONDS_PER_MINUTE = 60;
const MILLISECONDS_PER_SECOND = 1000;
const MUTE_RULE_NAME_PATTERN = /^[^\p{Cc}]+$/u;
/** cron() with five fields, or at() to the minute; the emulator checks the fields themselves. */
const SCHEDULE_EXPRESSION_PATTERN = /^(cron\(\S+( \S+){4}\)|at\(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}\))$/;

/** CloudWatch takes mute rule dates to the minute and refuses seconds. */
const wholeMinuteDate = z.iso
  .datetime({ offset: true })
  .refine(
    (text) => new Date(text).getTime() % (SECONDS_PER_MINUTE * MILLISECONDS_PER_SECOND) === 0,
    { message: 'Mute rule dates take whole minutes, without seconds' },
  );

const createMuteRuleSchema = z
  .object({
    name: z
      .string()
      .min(1)
      .max(MAX_NAME_LENGTH)
      .regex(MUTE_RULE_NAME_PATTERN, 'Mute rule names cannot contain control characters'),
    description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
    expression: z.string().regex(SCHEDULE_EXPRESSION_PATTERN, {
      message: 'The schedule must be cron() with five fields or at(yyyy-MM-ddThh:mm)',
    }),
    duration: z.string().min(1).max(MAX_SCHEDULE_FIELD_LENGTH),
    timezone: z.string().min(1).max(MAX_SCHEDULE_FIELD_LENGTH).optional(),
    alarmNames: z.array(alarmName).max(MAX_TARGET_ALARMS),
    startDate: wholeMinuteDate.optional(),
    expireDate: wholeMinuteDate.optional(),
  })
  .refine(
    (input) =>
      !input.expression.startsWith('at(') ||
      (input.startDate === undefined && input.expireDate === undefined),
    { message: 'One-time schedules take no start or expire date', path: ['startDate'] },
  );

export function createMuteRulesRoutes(service: MuteRulesService) {
  return new Hono()
    .get('/alarm-mute-rules', async (context) =>
      context.json({ muteRules: await service.listMuteRules() }),
    )
    .post('/alarm-mute-rules', validate('json', createMuteRuleSchema), async (context) =>
      context.json({ muteRule: await service.createMuteRule(context.req.valid('json')) }, 201),
    )
    .get('/alarm-mute-rules/:name', async (context) =>
      context.json({ muteRule: await service.getMuteRule(context.req.param('name')) }),
    )
    .delete('/alarm-mute-rules/:name', async (context) => {
      await service.deleteMuteRule(context.req.param('name'));
      return context.body(null, 204);
    })
    .get('/muted-alarms', async (context) =>
      context.json({ mutedAlarms: await service.listMutedAlarms() }),
    );
}
