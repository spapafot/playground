import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../../validation.js';
import { alarmName } from '../routes.js';
import { ONE_TIME_EXPRESSION_START, type MuteRulesService } from './mute-rules-service.js';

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

/** As the dates of a stored rule are written, which an edit is compared with. */
function toIsoInstant(text: string): string {
  return new Date(text).toISOString();
}

/** CloudWatch takes mute rule dates to the minute and refuses seconds. */
const wholeMinuteDate = z.iso
  .datetime({ offset: true })
  .refine(
    (text) => new Date(text).getTime() % (SECONDS_PER_MINUTE * MILLISECONDS_PER_SECOND) === 0,
    { message: 'Mute rule dates take whole minutes, without seconds' },
  )
  .transform(toIsoInstant);

const muteRuleSettings = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  expression: z.string().regex(SCHEDULE_EXPRESSION_PATTERN, {
    message: 'The schedule must be cron() with five fields or at(yyyy-MM-ddThh:mm)',
  }),
  duration: z.string().min(1).max(MAX_SCHEDULE_FIELD_LENGTH),
  timezone: z.string().min(1).max(MAX_SCHEDULE_FIELD_LENGTH).optional(),
  alarmNames: z.array(alarmName).max(MAX_TARGET_ALARMS),
  startDate: wholeMinuteDate.optional(),
  expireDate: wholeMinuteDate.optional(),
});

const oneTimeHasNoDates = {
  check: (input: { expression: string; startDate?: string; expireDate?: string }) =>
    !input.expression.startsWith(ONE_TIME_EXPRESSION_START) ||
    (input.startDate === undefined && input.expireDate === undefined),
  options: { message: 'One-time schedules take no start or expire date', path: ['startDate'] },
};

const createMuteRuleSchema = muteRuleSettings
  .extend({
    name: z
      .string()
      .min(1)
      .max(MAX_NAME_LENGTH)
      .regex(MUTE_RULE_NAME_PATTERN, 'Mute rule names cannot contain control characters'),
  })
  .refine(oneTimeHasNoDates.check, oneTimeHasNoDates.options);

/** What the form was opened with. Only compared, so it can break the rules of the form. */
const loadedMuteRule = z.object({
  description: z.string().optional(),
  expression: z.string(),
  duration: z.string(),
  timezone: z.string().optional(),
  alarmNames: z.array(z.string()),
  startDate: z.iso.datetime({ offset: true }).transform(toIsoInstant).optional(),
  expireDate: z.iso.datetime({ offset: true }).transform(toIsoInstant).optional(),
});

const updateMuteRuleSchema = muteRuleSettings
  .extend({ loaded: loadedMuteRule.optional() })
  .refine(oneTimeHasNoDates.check, oneTimeHasNoDates.options);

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
    .put('/alarm-mute-rules/:name', validate('json', updateMuteRuleSchema), async (context) => {
      const { loaded, ...settings } = context.req.valid('json');
      return context.json({
        muteRule: await service.updateMuteRule(context.req.param('name'), settings, loaded),
      });
    })
    .delete('/alarm-mute-rules/:name', async (context) => {
      await service.deleteMuteRule(context.req.param('name'));
      return context.body(null, 204);
    })
    .get('/muted-alarms', async (context) =>
      context.json({ mutedAlarms: await service.listMutedAlarms() }),
    );
}
