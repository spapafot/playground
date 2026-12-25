import {
  Action,
  FilterBehavior,
  FilterRequirement,
  LogType,
  MskEnhancedMonitoringLevel,
  OutputFormat,
  RecordFormat,
  ResourceType,
  SignalType,
  TelemetrySourceType,
  TelemetryType,
  VPCFlowLogTagFieldResourceType,
} from '@aws-sdk/client-observabilityadmin';
import { z } from 'zod';
import { editBody } from '../../shared/edit-body.js';
import { RETENTION_DAYS } from '../logs/routes.js';

const MAX_RULE_NAME_LENGTH = 100;
const RULE_NAME_PATTERN = /^[0-9A-Za-z\-_.#/]+$/;
const MIN_PIPELINE_NAME_LENGTH = 3;
const MAX_PIPELINE_NAME_LENGTH = 28;
const PIPELINE_NAME_PATTERN = /^[a-z][a-z0-9-]+$/;
const MAX_LOG_GROUP_PATTERN_LENGTH = 512;
const MAX_SELECTION_CRITERIA_LENGTH = 2048;
// The pipeline configuration limit of the API
const MAX_CONFIGURATION_LENGTH = 24_000;
const VPC_TRAFFIC_TYPES = ['ALL', 'ACCEPT', 'REJECT'] as const;
// VPC flow logs aggregate over 1 or 10 minutes
const VPC_AGGREGATION_INTERVALS = [60, 600] as const;
const MAX_NAMESPACE_LENGTH = 255;
export const KMS_KEY_ARN_PATTERN =
  /^arn:aws[a-zA-Z-]*:kms:[a-z0-9-]+:\d{12}:key\/(mrk-)?[a-f0-9-]+$/;
export const MAX_KMS_KEY_ARN_LENGTH = 2048;
const MAX_TAG_KEYS_PER_FIELD = 2;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_FIELD_DELIMITER_LENGTH = 5;
const MAX_HEADER_NAME_LENGTH = 64;
const MAX_REDACTED_FIELDS = 100;
const WAF_LABEL_PATTERN = /^[0-9A-Za-z_\-:.]+$/;
const MAX_WAF_LABEL_LENGTH = 1024;
// Limits of TestTelemetryPipeline
const MAX_TEST_RECORDS = 100;
const MAX_TEST_RECORD_BYTES = 256 * 1024;
const MAX_METRIC_SELECTORS = 100;

function oneOf<Value extends number>(values: readonly Value[], message: string) {
  return z
    .number()
    .refine((value): value is Value => (values as readonly number[]).includes(value), message);
}

export const telemetryRuleName = z
  .string()
  .min(1, 'Enter a rule name.')
  .max(MAX_RULE_NAME_LENGTH, `Rule names can be up to ${MAX_RULE_NAME_LENGTH} characters.`)
  .regex(
    RULE_NAME_PATTERN,
    'Rule names can contain only letters, numbers and the characters - _ . # /',
  );

const vpcFlowLogSettings = z.object({
  trafficType: z.enum(VPC_TRAFFIC_TYPES),
  maxAggregationInterval: oneOf(VPC_AGGREGATION_INTERVALS, 'Choose 1 minute or 10 minutes.'),
  logFormat: z.string().trim().default(''),
  tagFields: z
    .array(
      z.object({
        resourceType: z.enum(Object.values(VPCFlowLogTagFieldResourceType)),
        tagKeys: z
          .array(
            z
              .string()
              .min(1, 'Enter a tag key.')
              .max(MAX_TAG_KEY_LENGTH, `Tag keys can be up to ${MAX_TAG_KEY_LENGTH} characters.`),
          )
          .min(1, 'Enter a tag key.')
          .max(MAX_TAG_KEYS_PER_FIELD, 'Enter up to 2 tag keys for each resource type.'),
      }),
    )
    .default([]),
});

const wafFilterFields = z.object({
  behavior: z.enum(Object.values(FilterBehavior)),
  requirement: z.enum(Object.values(FilterRequirement)),
  actions: z.array(z.enum(Object.values(Action))),
  labels: z.array(
    z
      .string()
      .min(1, 'Enter a label.')
      .max(MAX_WAF_LABEL_LENGTH, `Labels can be up to ${MAX_WAF_LABEL_LENGTH} characters.`)
      .regex(
        WAF_LABEL_PATTERN,
        'Labels can contain only letters, numbers and the characters _ - : .',
      ),
  ),
});
const wafFilter = wafFilterFields.refine(
  (filter) => filter.actions.length + filter.labels.length > 0,
  { message: 'Choose a rule action or enter a label for each filter.' },
);

const wafLoggingSettings = z
  .object({
    redactedFields: z.object({
      uriPath: z.boolean(),
      queryString: z.boolean(),
      method: z.boolean(),
      headers: z.array(
        z
          .string()
          .min(1, 'Enter a header name.')
          .max(
            MAX_HEADER_NAME_LENGTH,
            `Header names can be up to ${MAX_HEADER_NAME_LENGTH} characters.`,
          ),
      ),
    }),
    loggingFilter: z
      .object({
        defaultBehavior: z.enum(Object.values(FilterBehavior)),
        filters: z.array(wafFilter).min(1, 'Add a filter.'),
      })
      .nullable(),
  })
  .refine(
    ({ redactedFields: fields }) =>
      [fields.uriPath, fields.queryString, fields.method].filter(Boolean).length +
        fields.headers.length <=
      MAX_REDACTED_FIELDS,
    { message: `Redact up to ${MAX_REDACTED_FIELDS} fields.` },
  );

const valueList = z.array(z.string()).optional();

const eventFieldSelector = z.object({
  Field: z.string().min(1, 'Each field selector needs a field.'),
  Equals: valueList,
  StartsWith: valueList,
  EndsWith: valueList,
  NotEquals: valueList,
  NotStartsWith: valueList,
  NotEndsWith: valueList,
});
const advancedEventSelector = z.object({
  Name: z.string().optional(),
  FieldSelectors: z
    .array(eventFieldSelector)
    .min(1, 'Each event selector needs at least one field selector.'),
});

export const telemetryRuleSettings = z.object({
  resourceType: z.enum(Object.values(ResourceType), { message: 'Choose a resource type.' }),
  telemetryType: z.enum(Object.values(TelemetryType), { message: 'Choose a telemetry type.' }),
  sourceTypes: z.array(z.enum(Object.values(TelemetrySourceType))),
  destination: z
    .object({
      logGroupPattern: z
        .string()
        .max(
          MAX_LOG_GROUP_PATTERN_LENGTH,
          `Log group names can be up to ${MAX_LOG_GROUP_PATTERN_LENGTH} characters.`,
        ),
      retentionInDays: oneOf(RETENTION_DAYS, 'Choose a retention period.').nullable(),
      kmsKeyArn: z
        .string()
        .trim()
        .max(MAX_KMS_KEY_ARN_LENGTH)
        .refine(
          (arn) => arn === '' || KMS_KEY_ARN_PATTERN.test(arn),
          'Enter the ARN of a KMS key, such as arn:aws:kms:us-east-1:111122223333:key/<key id>.',
        )
        .default(''),
      vpcFlowLogs: vpcFlowLogSettings.nullable(),
    })
    .nullable(),
  selectionCriteria: z
    .string()
    .max(
      MAX_SELECTION_CRITERIA_LENGTH,
      `Selection criteria can be up to ${MAX_SELECTION_CRITERIA_LENGTH} characters.`,
    ),
  allowFieldUpdates: z.boolean().default(false),
  logTypes: z.array(z.enum(Object.values(LogType))).default([]),
  loadBalancerLogging: z
    .object({
      outputFormat: z.enum(Object.values(OutputFormat)).nullable(),
      fieldDelimiter: z
        .string()
        .max(
          MAX_FIELD_DELIMITER_LENGTH,
          `Field delimiters can be up to ${MAX_FIELD_DELIMITER_LENGTH} characters.`,
        ),
    })
    .nullable()
    .default(null),
  wafLogging: wafLoggingSettings.nullable().default(null),
  cloudTrailEventSelectors: z
    .array(advancedEventSelector)
    .min(1, 'Add at least one event selector.')
    .nullable()
    .default(null),
  mskEnhancedMonitoring: z.enum(Object.values(MskEnhancedMonitoringLevel)).nullable().default(null),
});

/** Read from a stored rule, which other tools can have set up outside the limits of the form. */
const loadedTelemetryRule = telemetryRuleSettings.extend({
  destination: z
    .object({
      logGroupPattern: z.string(),
      retentionInDays: z.number().nullable(),
      kmsKeyArn: z.string().default(''),
      vpcFlowLogs: z
        .object({
          trafficType: z.string(),
          maxAggregationInterval: z.number(),
          logFormat: z.string().default(''),
          tagFields: z
            .array(
              z.object({
                resourceType: z.enum(Object.values(VPCFlowLogTagFieldResourceType)),
                tagKeys: z.array(z.string()),
              }),
            )
            .default([]),
        })
        .nullable(),
    })
    .nullable(),
  selectionCriteria: z.string(),
  loadBalancerLogging: z
    .object({
      outputFormat: z.enum(Object.values(OutputFormat)).nullable(),
      fieldDelimiter: z.string(),
    })
    .nullable()
    .default(null),
  wafLogging: z
    .object({
      redactedFields: z.object({
        uriPath: z.boolean(),
        queryString: z.boolean(),
        method: z.boolean(),
        headers: z.array(z.string()),
      }),
      loggingFilter: z
        .object({
          defaultBehavior: z.enum(Object.values(FilterBehavior)),
          filters: z.array(wafFilterFields.extend({ labels: z.array(z.string()) })),
        })
        .nullable(),
    })
    .nullable()
    .default(null),
  cloudTrailEventSelectors: z
    .array(z.object({ Name: z.string().optional(), FieldSelectors: z.array(eventFieldSelector) }))
    .nullable()
    .default(null),
});

/** `loaded` is what the form was opened with: only what differs from it is saved. */
export const updateTelemetryRuleSchema = editBody(telemetryRuleSettings.shape, loadedTelemetryRule);

export const createTelemetryRuleSchema = telemetryRuleSettings.extend({ name: telemetryRuleName });

export const telemetryPipelineName = z
  .string()
  .min(
    MIN_PIPELINE_NAME_LENGTH,
    `Pipeline names need at least ${MIN_PIPELINE_NAME_LENGTH} characters.`,
  )
  .max(
    MAX_PIPELINE_NAME_LENGTH,
    `Pipeline names can be up to ${MAX_PIPELINE_NAME_LENGTH} characters.`,
  )
  .regex(
    PIPELINE_NAME_PATTERN,
    'Pipeline names start with a lowercase letter and contain only lowercase letters, numbers and hyphens.',
  );

export const pipelineConfigurationSchema = z.object({
  configuration: z
    .string()
    .trim()
    .min(1, 'Enter the pipeline configuration.')
    .max(
      MAX_CONFIGURATION_LENGTH,
      `The configuration can be up to ${MAX_CONFIGURATION_LENGTH} characters.`,
    ),
});

export const updatePipelineSchema = pipelineConfigurationSchema.extend({
  /** The configuration that the page was opened with. */
  loaded: z.string().optional(),
});

export const createPipelineSchema = pipelineConfigurationSchema.extend({
  name: telemetryPipelineName,
});

export const pipelineTestSchema = pipelineConfigurationSchema.extend({
  recordFormat: z.enum(Object.values(RecordFormat)),
  signalType: z.enum(Object.values(SignalType)),
  records: z
    .array(
      z
        .string()
        .refine(
          (record) => Buffer.byteLength(record) <= MAX_TEST_RECORD_BYTES,
          'Each sample record can be up to 256 KB.',
        ),
    )
    .min(1, 'Enter at least one sample record.')
    .max(MAX_TEST_RECORDS, `Enter up to ${MAX_TEST_RECORDS} sample records.`),
});

export const runningSchema = z.object({ running: z.boolean() });

const metricSelector = z.object({
  namespace: z
    .string()
    .trim()
    .min(1, 'Enter a namespace.')
    .max(MAX_NAMESPACE_LENGTH)
    .refine((namespace) => !namespace.startsWith(':'), 'Namespaces cannot start with a colon.'),
  metricNames: z.array(z.string().trim().min(1).max(MAX_NAMESPACE_LENGTH)),
});

const loadedMetricSelector = z.object({ namespace: z.string(), metricNames: z.array(z.string()) });

export const otelEnrichmentSchema = z
  .object({
    running: z.boolean(),
    enableTagEnrichment: z.boolean().default(true),
    includeFilters: z.array(metricSelector).default([]),
    excludeFilters: z.array(metricSelector).default([]),
    /** What the dialog was opened with. */
    loaded: z
      .object({
        status: z.string(),
        enableTagEnrichment: z.boolean(),
        includeFilters: z.array(loadedMetricSelector),
        excludeFilters: z.array(loadedMetricSelector),
      })
      .optional(),
  })
  .refine(
    (input) => input.includeFilters.length + input.excludeFilters.length <= MAX_METRIC_SELECTORS,
    { message: `Add up to ${MAX_METRIC_SELECTORS} namespace filters.`, path: ['includeFilters'] },
  );
