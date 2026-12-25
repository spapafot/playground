import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { editBody } from '../../shared/edit-body.js';
import { metricDimensions, metricStatistic } from '../metrics/routes.js';
import { MATH_EXPRESSION_ID } from './alarm-queries.js';
import {
  ALARM_STATES,
  type AlarmsService,
  ANOMALY_COMPARISON_OPERATORS,
  STATIC_COMPARISON_OPERATORS,
  isAnomalyOperator,
  TREAT_MISSING_DATA_VALUES,
} from './alarms-service.js';

const MAX_NAME_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 1024;
/** PutMetricAlarm and PutCompositeAlarm take at most five actions per state. */
const MAX_ACTIONS = 5;
const MAX_ALARM_RULE_LENGTH = 10_240;
/** The longest suppressor wait or extension period CloudWatch takes, in seconds. */
const MAX_SUPPRESSOR_PERIOD_SECONDS = 86_400;
const MAX_TAG_COUNT = 50;
/** Alarm periods below a minute are the high-resolution ones. */
const HIGH_RESOLUTION_ALARM_PERIODS = [10, 20, 30];
const SECONDS_PER_MINUTE = 60;
// Names may hold any printable character, slashes included; the web encodes them in the path
const ALARM_NAME_PATTERN = /^[^\p{Cc}]+$/u;

export const alarmName = z
  .string()
  .min(1)
  .max(MAX_NAME_LENGTH)
  .regex(ALARM_NAME_PATTERN, 'Alarm names cannot contain control characters');

const alarmPeriod = z
  .number()
  .int()
  .positive()
  .refine(
    (period) => HIGH_RESOLUTION_ALARM_PERIODS.includes(period) || period % SECONDS_PER_MINUTE === 0,
    { message: 'Period must be 10, 20, 30 or a multiple of 60 seconds' },
  );

const actionArns = z.array(z.string().startsWith('arn:')).max(MAX_ACTIONS);

const tagMap = z.record(z.string().min(1), z.string());
const alarmTags = tagMap.refine((tags) => Object.keys(tags).length <= MAX_TAG_COUNT, {
  message: `An alarm can have at most ${MAX_TAG_COUNT} tags`,
});

/** IDs in metric math start with a lower-case letter; e1 names the alarm's expression. */
const MATH_METRIC_ID_PATTERN = /^[a-z][a-zA-Z0-9_]{0,254}$/;
const MAX_MATH_METRICS = 10;
const MAX_EXPRESSION_LENGTH = 2048;
/** WarmUpConfiguration's range, in minutes. */
const MAX_WARM_UP_MINUTES = 2880;
const MAX_TIMEZONE_LENGTH = 50;

const mathSettings = z
  .object({
    expression: z.string().trim().min(1).max(MAX_EXPRESSION_LENGTH),
    label: z.string().max(MAX_NAME_LENGTH).optional(),
    metrics: z
      .array(
        z.object({
          id: z
            .string()
            .regex(MATH_METRIC_ID_PATTERN, 'IDs start with a lower-case letter')
            .refine(
              (id) => id !== MATH_EXPRESSION_ID,
              `${MATH_EXPRESSION_ID} names the expression`,
            ),
          namespace: z.string().min(1).max(MAX_NAME_LENGTH),
          metricName: z.string().min(1).max(MAX_NAME_LENGTH),
          dimensions: metricDimensions,
          statistic: metricStatistic,
        }),
      )
      .min(1)
      .max(MAX_MATH_METRICS),
  })
  .refine((math) => new Set(math.metrics.map((metric) => metric.id)).size === math.metrics.length, {
    message: 'Each metric needs its own ID',
    path: ['metrics'],
  });

const metricAlarmSettings = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  namespace: z.string().min(1).max(MAX_NAME_LENGTH),
  metricName: z.string().min(1).max(MAX_NAME_LENGTH),
  dimensions: metricDimensions,
  statistic: metricStatistic,
  period: alarmPeriod,
  evaluationPeriods: z.number().int().min(1),
  datapointsToAlarm: z.number().int().min(1),
  threshold: z.number().optional(),
  comparisonOperator: z.enum([...STATIC_COMPARISON_OPERATORS, ...ANOMALY_COMPARISON_OPERATORS]),
  anomalyBandWidth: z.number().positive().optional(),
  math: mathSettings.optional(),
  wallClockWindow: z
    .object({ timezone: z.string().trim().max(MAX_TIMEZONE_LENGTH).optional() })
    .optional(),
  warmUp: z
    .object({
      minutes: z.number().int().min(1).max(MAX_WARM_UP_MINUTES),
      waitForFullPeriod: z.boolean(),
    })
    .optional(),
  treatMissingData: z.enum(TREAT_MISSING_DATA_VALUES),
  actionsEnabled: z.boolean().optional(),
  alarmActions: actionArns,
  okActions: actionArns,
  insufficientDataActions: actionArns,
});

/** A static operator takes a threshold, a band operator a band width, and neither the other. */
const thresholdMatchesOperator = {
  check: (input: { comparisonOperator: string; threshold?: number; anomalyBandWidth?: number }) =>
    isAnomalyOperator(input.comparisonOperator)
      ? input.anomalyBandWidth !== undefined && input.threshold === undefined
      : input.threshold !== undefined && input.anomalyBandWidth === undefined,
  options: {
    message:
      'Static conditions take a threshold, anomaly detection conditions take a band width instead',
    path: ['threshold'],
  },
};

const datapointsWithinPeriods = {
  check: (input: { datapointsToAlarm: number; evaluationPeriods: number }) =>
    input.datapointsToAlarm <= input.evaluationPeriods,
  options: {
    message: 'Datapoints to alarm must be less than or equal to the evaluation periods',
    path: ['datapointsToAlarm'],
  },
};

/** Playground's math alarms compare the expression with a static threshold. */
const mathTakesStaticThreshold = {
  check: (input: { comparisonOperator: string; math?: unknown }) =>
    input.math === undefined || !isAnomalyOperator(input.comparisonOperator),
  options: { message: 'Metric math alarms take a static threshold', path: ['comparisonOperator'] },
};

const MAX_INSIGHTS_QUERY_LENGTH = 2048;
// A Metrics Insights query is one SELECT statement
const INSIGHTS_QUERY_PATTERN = /^\s*SELECT\s/i;

const queryAlarmSettings = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  query: z
    .string()
    .trim()
    .min(1)
    .max(MAX_INSIGHTS_QUERY_LENGTH)
    .regex(INSIGHTS_QUERY_PATTERN, 'A Metrics Insights query starts with SELECT'),
  label: z.string().max(MAX_NAME_LENGTH).optional(),
  period: alarmPeriod,
  evaluationPeriods: z.number().int().min(1),
  datapointsToAlarm: z.number().int().min(1),
  threshold: z.number(),
  comparisonOperator: z.enum(STATIC_COMPARISON_OPERATORS),
  wallClockWindow: metricAlarmSettings.shape.wallClockWindow,
  warmUp: metricAlarmSettings.shape.warmUp,
  treatMissingData: z.enum(TREAT_MISSING_DATA_VALUES),
  actionsEnabled: z.boolean().optional(),
  alarmActions: actionArns,
  okActions: actionArns,
  insufficientDataActions: actionArns,
});

const createQueryAlarmSchema = queryAlarmSettings
  .extend({ name: alarmName, tags: alarmTags.optional() })
  .refine(datapointsWithinPeriods.check, datapointsWithinPeriods.options);

const createAlarmSchema = metricAlarmSettings
  .extend({ name: alarmName, tags: alarmTags.optional() })
  .refine(datapointsWithinPeriods.check, datapointsWithinPeriods.options)
  .refine(thresholdMatchesOperator.check, thresholdMatchesOperator.options)
  .refine(mathTakesStaticThreshold.check, mathTakesStaticThreshold.options);

/** An alarm made elsewhere can hold another statistic, such as tm99, and any math. */
const loadedMath = z.object({
  expression: z.string(),
  label: z.string().optional(),
  metrics: z.array(
    z.object({
      id: z.string(),
      namespace: z.string(),
      metricName: z.string(),
      dimensions: metricDimensions,
      statistic: z.string(),
    }),
  ),
});
/**
 * The settings that the page was filled from: the save then changes only what differs from them.
 * An edit can turn an alarm on a metric into one on a query, so both routes take both kinds.
 */
const loadedAlarmSettings = z.union([
  metricAlarmSettings.extend({ statistic: z.string(), math: loadedMath.optional() }),
  queryAlarmSettings.extend({ query: z.string() }),
]);

const updateQueryAlarmSchema = editBody(queryAlarmSettings.shape, loadedAlarmSettings).refine(
  datapointsWithinPeriods.check,
  datapointsWithinPeriods.options,
);

const updateAlarmSchema = editBody(metricAlarmSettings.shape, loadedAlarmSettings)
  .refine(datapointsWithinPeriods.check, datapointsWithinPeriods.options)
  .refine(thresholdMatchesOperator.check, thresholdMatchesOperator.options)
  .refine(mathTakesStaticThreshold.check, mathTakesStaticThreshold.options);

const suppressorPeriod = z.number().int().min(0).max(MAX_SUPPRESSOR_PERIOD_SECONDS);

const compositeAlarmSettings = z
  .object({
    description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
    alarmRule: z.string().trim().min(1).max(MAX_ALARM_RULE_LENGTH),
    actionsEnabled: z.boolean().optional(),
    alarmActions: actionArns,
    okActions: actionArns,
    insufficientDataActions: actionArns,
    actionsSuppressor: alarmName.optional(),
    actionsSuppressorWaitPeriod: suppressorPeriod.optional(),
    actionsSuppressorExtensionPeriod: suppressorPeriod.optional(),
  })
  .refine(
    (input) =>
      !input.actionsSuppressor ||
      (input.actionsSuppressorWaitPeriod !== undefined &&
        input.actionsSuppressorExtensionPeriod !== undefined),
    {
      message: 'An actions suppressor needs a wait period and an extension period',
      path: ['actionsSuppressorWaitPeriod'],
    },
  );

const updateCompositeAlarmSchema = compositeAlarmSettings.and(
  z.object({ loaded: compositeAlarmSettings.optional() }),
);

const createCompositeAlarmSchema = compositeAlarmSettings.and(
  z.object({ name: alarmName, tags: alarmTags.optional() }),
);

const MAX_QUERY_LENGTH = 10_000;
const MAX_AGGREGATION_LENGTH = 2048;
const MAX_LOG_GROUPS = 50;
const MAX_LOG_GROUP_NAME_LENGTH = 512;
const MAX_QUERY_RESULTS = 100;
/** 30 days, the longest offset a scheduled query takes. */
const MAX_TIME_OFFSET_SECONDS = 2_592_000;
const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;
const ROLE_ARN_PATTERN = /^arn:aws[\w-]*:iam::\d{12}:role\/.+$/;
// rate() with a whole number of minutes, hours or days, or cron() with five or six fields
const SCHEDULE_PATTERN =
  /^(rate\([1-9]\d* (minute|minutes|hour|hours|day|days)\)|cron\(\S+( \S+){4,5}\))$/;
/** A query that runs its own stats fails every run: the alarm aggregates the results itself. */
export const STATS_COMMAND_PATTERN = /(^|\|)\s*stats\b/i;

const logAlarmRole = z.union([
  z.object({ roleArn: z.string().regex(ROLE_ARN_PATTERN, 'Choose an IAM role') }),
  z.object({
    newRoleName: z
      .string()
      .regex(ROLE_NAME_PATTERN, 'Role names use up to 64 letters, numbers and +=,.@_-'),
  }),
]);

const queryResults = z.number().int().min(1).max(MAX_QUERY_RESULTS);

const logAlarmFields = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  queryString: z
    .string()
    .trim()
    .min(1)
    .max(MAX_QUERY_LENGTH)
    .refine((query) => !STATS_COMMAND_PATTERN.test(query), {
      message: 'Leave out the stats command: the alarm aggregates the results itself',
    }),
  logGroupNames: z
    .array(z.string().min(1).max(MAX_LOG_GROUP_NAME_LENGTH))
    .min(1)
    .max(MAX_LOG_GROUPS),
  role: logAlarmRole,
  scheduleExpression: z.string().trim().regex(SCHEDULE_PATTERN, {
    message: 'The schedule must be rate(<number> minutes|hours|days) or cron() with 5 or 6 fields',
  }),
  startTimeOffset: z.number().int().min(1).max(MAX_TIME_OFFSET_SECONDS),
  endTimeOffset: z.number().int().min(0).max(MAX_TIME_OFFSET_SECONDS),
  aggregationExpression: z.string().trim().min(1).max(MAX_AGGREGATION_LENGTH),
  queryResultsToEvaluate: queryResults,
  queryResultsToAlarm: queryResults,
  threshold: z.number(),
  comparisonOperator: z.enum(STATIC_COMPARISON_OPERATORS),
  treatMissingData: z.enum(TREAT_MISSING_DATA_VALUES),
  actionsEnabled: z.boolean().optional(),
  alarmActions: actionArns,
  okActions: actionArns,
  insufficientDataActions: actionArns,
});

const resultsWithinEvaluated = {
  check: (input: { queryResultsToAlarm: number; queryResultsToEvaluate: number }) =>
    input.queryResultsToAlarm <= input.queryResultsToEvaluate,
  options: {
    message: 'Query results to alarm must be less than or equal to the results evaluated',
    path: ['queryResultsToAlarm'],
  },
};

const rangeEndsAfterStart = {
  check: (input: { startTimeOffset: number; endTimeOffset: number }) =>
    input.endTimeOffset < input.startTimeOffset,
  options: { message: 'The query time range must end after it starts', path: ['endTimeOffset'] },
};

/** Only the types: an alarm made elsewhere can hold a query that Playground does not take. */
const loadedLogAlarmSettings = logAlarmFields.extend({
  queryString: z.string(),
  role: z.object({ roleArn: z.string() }),
  scheduleExpression: z.string(),
  startTimeOffset: z.number(),
  endTimeOffset: z.number(),
  aggregationExpression: z.string(),
});

const updateLogAlarmSchema = editBody(logAlarmFields.shape, loadedLogAlarmSettings)
  .refine(resultsWithinEvaluated.check, resultsWithinEvaluated.options)
  .refine(rangeEndsAfterStart.check, rangeEndsAfterStart.options);

const createLogAlarmSchema = logAlarmFields
  .extend({ name: alarmName, tags: alarmTags.optional() })
  .refine(resultsWithinEvaluated.check, resultsWithinEvaluated.options)
  .refine(rangeEndsAfterStart.check, rangeEndsAfterStart.options);

const listAlarmsQuery = z.object({ state: z.enum(ALARM_STATES).optional() });
const actionsEnabledSchema = z.object({ enabled: z.boolean() });
const tagsSchema = z.object({ tags: alarmTags, loaded: tagMap.optional() });

export function createAlarmsRoutes(service: AlarmsService) {
  return new Hono()
    .get('/alarms', validate('query', listAlarmsQuery), async (context) =>
      context.json({ alarms: await service.listAlarms(context.req.valid('query').state) }),
    )
    .post('/alarms', validate('json', createAlarmSchema), async (context) =>
      context.json({ alarm: await service.createAlarm(context.req.valid('json')) }, 201),
    )
    .post('/query-alarms', validate('json', createQueryAlarmSchema), async (context) =>
      context.json({ alarm: await service.createQueryAlarm(context.req.valid('json')) }, 201),
    )
    .put('/query-alarms/:name', validate('json', updateQueryAlarmSchema), async (context) => {
      const { loaded, ...settings } = context.req.valid('json');
      return context.json({
        alarm: await service.updateQueryAlarm(context.req.param('name'), settings, loaded),
      });
    })
    .post('/composite-alarms', validate('json', createCompositeAlarmSchema), async (context) =>
      context.json({ alarm: await service.createCompositeAlarm(context.req.valid('json')) }, 201),
    )
    .post('/log-alarms', validate('json', createLogAlarmSchema), async (context) =>
      context.json({ alarm: await service.createLogAlarm(context.req.valid('json')) }, 201),
    )
    .put('/log-alarms/:name', validate('json', updateLogAlarmSchema), async (context) => {
      const { loaded, ...settings } = context.req.valid('json');
      return context.json({
        alarm: await service.updateLogAlarm(context.req.param('name'), settings, loaded),
      });
    })
    .put(
      '/composite-alarms/:name',
      validate('json', updateCompositeAlarmSchema),
      async (context) => {
        const { loaded, ...settings } = context.req.valid('json');
        return context.json({
          alarm: await service.updateCompositeAlarm(context.req.param('name'), settings, loaded),
        });
      },
    )
    .get('/alarms/:name', async (context) =>
      context.json({ alarm: await service.getAlarm(context.req.param('name')) }),
    )
    .put('/alarms/:name', validate('json', updateAlarmSchema), async (context) => {
      const { loaded, ...settings } = context.req.valid('json');
      return context.json({
        alarm: await service.updateAlarm(context.req.param('name'), settings, loaded),
      });
    })
    .delete('/alarms/:name', async (context) => {
      await service.deleteAlarm(context.req.param('name'));
      return context.body(null, 204);
    })
    .put(
      '/alarms/:name/actions-enabled',
      validate('json', actionsEnabledSchema),
      async (context) => {
        await service.setActionsEnabled(
          context.req.param('name'),
          context.req.valid('json').enabled,
        );
        return context.body(null, 204);
      },
    )
    .get('/alarms/:name/history', async (context) =>
      context.json({ items: await service.getAlarmHistory(context.req.param('name')) }),
    )
    .get('/alarms/:name/tags', async (context) =>
      context.json({ tags: await service.getTags(context.req.param('name')) }),
    )
    .put('/alarms/:name/tags', validate('json', tagsSchema), async (context) => {
      await service.setTags(context.req.param('name'), context.req.valid('json'));
      return context.body(null, 204);
    })
    .get('/alarms/:name/children', async (context) =>
      context.json({ alarms: await service.getChildren(context.req.param('name')) }),
    )
    .get('/alarms/:name/parents', async (context) =>
      context.json({ alarms: await service.getParents(context.req.param('name')) }),
    )
    .get('/alarms/:name/contributors', async (context) =>
      context.json({ contributors: await service.getContributors(context.req.param('name')) }),
    );
}
