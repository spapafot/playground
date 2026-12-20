import {
  ResourceType,
  TelemetrySourceType,
  TelemetryType,
} from '@aws-sdk/client-observabilityadmin';
import { z } from 'zod';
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
      vpcFlowLogs: z
        .object({
          trafficType: z.enum(VPC_TRAFFIC_TYPES),
          maxAggregationInterval: oneOf(
            VPC_AGGREGATION_INTERVALS,
            'Choose 1 minute or 10 minutes.',
          ),
        })
        .nullable(),
    })
    .nullable(),
  selectionCriteria: z
    .string()
    .max(
      MAX_SELECTION_CRITERIA_LENGTH,
      `Selection criteria can be up to ${MAX_SELECTION_CRITERIA_LENGTH} characters.`,
    ),
});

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

export const createPipelineSchema = pipelineConfigurationSchema.extend({
  name: telemetryPipelineName,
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

export const otelEnrichmentSchema = z
  .object({
    running: z.boolean(),
    enableTagEnrichment: z.boolean().default(true),
    includeFilters: z.array(metricSelector).default([]),
    excludeFilters: z.array(metricSelector).default([]),
  })
  .refine(
    (input) => input.includeFilters.length + input.excludeFilters.length <= MAX_METRIC_SELECTORS,
    { message: `Add up to ${MAX_METRIC_SELECTORS} namespace filters.`, path: ['includeFilters'] },
  );
