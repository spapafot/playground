import { CLOUDWATCH_BASE_PATH } from '../cloudwatch-paths';

const INGESTION_PATH = `${CLOUDWATCH_BASE_PATH}/ingestion`;
const RULES_PATH = `${INGESTION_PATH}/rules`;
const PIPELINES_PATH = `${INGESTION_PATH}/pipelines`;
const S3_TABLE_INTEGRATIONS_PATH = `${INGESTION_PATH}/s3-table-integrations`;

/** The Ingestion page's open tab. */
export const INGESTION_TAB_SEARCH_PARAM = 'tab';
export const INGESTION_TABS = {
  telemetryConfig: 'telemetry-config',
  enablementRules: 'enablement-rules',
  pipelines: 'pipelines',
  s3TableIntegrations: 's3-table-integrations',
} as const;
export type IngestionTab = (typeof INGESTION_TABS)[keyof typeof INGESTION_TABS];

export const telemetryPaths = {
  ingestion: INGESTION_PATH,
  ingestionTab: (tab: IngestionTab) =>
    `${INGESTION_PATH}?${INGESTION_TAB_SEARCH_PARAM}=${encodeURIComponent(tab)}`,
  // "create" is not a valid target for the :rule and :pipeline routes; register it first
  createRule: `${RULES_PATH}/create`,
  editRulePattern: `${RULES_PATH}/:rule/edit`,
  editRule: (name: string) => `${RULES_PATH}/${encodeURIComponent(name)}/edit`,
  createPipeline: `${PIPELINES_PATH}/create`,
  editPipelinePattern: `${PIPELINES_PATH}/:pipeline/edit`,
  editPipeline: (name: string) => `${PIPELINES_PATH}/${encodeURIComponent(name)}/edit`,
  createS3TableIntegration: `${S3_TABLE_INTEGRATIONS_PATH}/create`,
  setup: `${CLOUDWATCH_BASE_PATH}/setup`,
};
