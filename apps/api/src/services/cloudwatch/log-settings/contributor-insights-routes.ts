import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { editBody } from '../../shared/edit-body.js';
import { logGroupName } from '../logs/routes.js';
import {
  type ContributorInsightsService,
  MAX_RULE_LOG_GROUPS,
  RULE_FILTER_OPERATORS,
} from './contributor-insights-service.js';

const MAX_RULE_NAME_LENGTH = 128;
const RULE_NAME_PATTERN = /^[\x20-\x7E]+$/;
const MAX_KEYS = 4;
const MAX_FILTERS = 4;
const MIN_PERIOD_SECONDS = 60;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

const fieldName = z.string().trim().min(1, 'Enter a field');

const ruleFilter = z.object({
  match: fieldName,
  operator: z.enum(RULE_FILTER_OPERATORS),
  values: z.union([z.array(z.union([z.string(), z.number()])).min(1), z.boolean()]),
});

const ruleName = z
  .string()
  .trim()
  .min(1, 'Enter a rule name')
  .max(MAX_RULE_NAME_LENGTH, `Rule names can be up to ${MAX_RULE_NAME_LENGTH} characters`)
  .regex(RULE_NAME_PATTERN, 'Rule names use printable ASCII characters');

const ruleSettings = z.object({
  logGroupNames: z.array(logGroupName).min(1, 'Choose a log group').max(MAX_RULE_LOG_GROUPS),
  logFormat: z.enum(['JSON', 'CLF']),
  keys: z
    .array(fieldName)
    .min(1, 'Add at least one key')
    .max(MAX_KEYS, `A rule can have up to ${MAX_KEYS} keys`),
  aggregateOn: z.enum(['Count', 'Sum']),
  valueField: fieldName.optional(),
  filters: z.array(ruleFilter).max(MAX_FILTERS, `A rule can have up to ${MAX_FILTERS} filters`),
  enabled: z.boolean(),
});

function sumNeedsValueField<T extends { aggregateOn: string; valueField?: string }>(input: T) {
  return input.aggregateOn === 'Count' || input.valueField !== undefined;
}
const VALUE_FIELD_ISSUE = { path: ['valueField'], message: 'Enter the field to sum' };

const createRuleSchema = ruleSettings
  .extend({ name: ruleName })
  .refine(sumNeedsValueField, VALUE_FIELD_ISSUE);
/** Read from a stored rule, which may break the rules for what a user enters. */
const loadedRule = ruleSettings.extend({
  logGroupNames: z.array(z.string()),
  keys: z.array(z.string()),
  valueField: z.string().optional(),
  filters: z.array(
    ruleFilter.extend({
      values: z.union([z.array(z.union([z.string(), z.number()])), z.boolean()]),
    }),
  ),
});
/** `loaded` is what the form was opened with: only what differs from it is saved. */
const updateRuleSchema = editBody(ruleSettings.shape, loadedRule).refine(
  sumNeedsValueField,
  VALUE_FIELD_ISSUE,
);

const ruleStateSchema = z.object({ enabled: z.boolean() });

const wholeNumber = z.string().regex(WHOLE_NUMBER_PATTERN).transform(Number);
const reportQuery = z
  .object({
    startTime: wholeNumber,
    endTime: wholeNumber,
    period: wholeNumber.refine((seconds) => seconds >= MIN_PERIOD_SECONDS && seconds % 60 === 0, {
      message: 'The period is a whole number of minutes',
    }),
  })
  .refine((query) => query.startTime < query.endTime, {
    path: ['endTime'],
    message: 'The end time must be after the start time',
  });

export function createContributorInsightsRoutes(service: ContributorInsightsService) {
  return new Hono()
    .get('/log-groups/:name/contributor-insights-rules', async (context) =>
      context.json({ rules: await service.listRulesOfLogGroup(context.req.param('name')) }),
    )
    .post('/contributor-insights-rules', validate('json', createRuleSchema), async (context) => {
      const rule = await service.createRule(context.req.valid('json'));
      return context.json({ rule }, 201);
    })
    .get('/contributor-insights-rules/:rule', async (context) =>
      context.json({ rule: await service.getRule(context.req.param('rule')) }),
    )
    .put(
      '/contributor-insights-rules/:rule',
      validate('json', updateRuleSchema),
      async (context) => {
        const { loaded, ...edited } = context.req.valid('json');
        const rule = await service.updateRule(context.req.param('rule'), edited, loaded);
        return context.json({ rule });
      },
    )
    .put(
      '/contributor-insights-rules/:rule/state',
      validate('json', ruleStateSchema),
      async (context) => {
        await service.setRuleEnabled(context.req.param('rule'), context.req.valid('json').enabled);
        return context.body(null, 204);
      },
    )
    .delete('/contributor-insights-rules/:rule', async (context) => {
      await service.deleteRule(context.req.param('rule'));
      return context.body(null, 204);
    })
    .get(
      '/contributor-insights-rules/:rule/report',
      validate('query', reportQuery),
      async (context) => {
        const query = context.req.valid('query');
        const report = await service.getReport(context.req.param('rule'), {
          startTime: new Date(query.startTime),
          endTime: new Date(query.endTime),
          period: query.period,
        });
        return context.json({ report });
      },
    );
}
