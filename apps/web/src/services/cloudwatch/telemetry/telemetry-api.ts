import { request } from '../../../api/client';
import type {
  AssociateDataSourceInput,
  CreateS3TableIntegrationInput,
  CreateTelemetryRuleInput,
  OTelEnrichment,
  OTelEnrichmentInput,
  PipelineConfigurationError,
  PipelineTestInput,
  PipelineTestResult,
  ResourceTelemetry,
  S3TableIntegration,
  S3TableIntegrationDataSource,
  TelemetryEnrichment,
  TelemetryEvaluation,
  TelemetryPipelineDetail,
  TelemetryPipelineSummary,
  TelemetryRuleDetail,
  TelemetryRuleEdit,
  TelemetryRuleSummary,
} from './telemetry-types';

const BASE_PATH = '/cloudwatch/telemetry';

function rulePath(name: string): string {
  return `${BASE_PATH}/rules/${encodeURIComponent(name)}`;
}

function pipelinePath(name: string): string {
  return `${BASE_PATH}/pipelines/${encodeURIComponent(name)}`;
}

const S3_TABLE_INTEGRATIONS_PATH = `${BASE_PATH}/s3-table-integrations`;

function integrationSourcesPath(integrationArn: string): string {
  return `${S3_TABLE_INTEGRATIONS_PATH}/${encodeURIComponent(integrationArn)}/sources`;
}

export const telemetryApi = {
  getEvaluation: async (): Promise<TelemetryEvaluation> =>
    (await request<{ evaluation: TelemetryEvaluation }>(`${BASE_PATH}/evaluation`)).evaluation,

  setEvaluation: async (running: boolean): Promise<TelemetryEvaluation> =>
    (
      await request<{ evaluation: TelemetryEvaluation }>(`${BASE_PATH}/evaluation`, {
        method: 'PUT',
        body: { running },
      })
    ).evaluation,

  listResources: async (): Promise<ResourceTelemetry[]> =>
    (await request<{ resources: ResourceTelemetry[] }>(`${BASE_PATH}/resources`)).resources,

  listRules: async (): Promise<TelemetryRuleSummary[]> =>
    (await request<{ rules: TelemetryRuleSummary[] }>(`${BASE_PATH}/rules`)).rules,

  getRule: async (name: string): Promise<TelemetryRuleDetail> =>
    (await request<{ rule: TelemetryRuleDetail }>(rulePath(name))).rule,

  createRule: async (input: CreateTelemetryRuleInput): Promise<TelemetryRuleDetail> =>
    (
      await request<{ rule: TelemetryRuleDetail }>(`${BASE_PATH}/rules`, {
        method: 'POST',
        body: input,
      })
    ).rule,

  updateRule: async (
    name: string,
    { settings, loaded }: TelemetryRuleEdit,
  ): Promise<TelemetryRuleDetail> =>
    (
      await request<{ rule: TelemetryRuleDetail }>(rulePath(name), {
        method: 'PUT',
        body: { ...settings, loaded },
      })
    ).rule,

  deleteRule: async (name: string): Promise<void> => {
    await request<void>(rulePath(name), { method: 'DELETE' });
  },

  listPipelines: async (): Promise<TelemetryPipelineSummary[]> =>
    (await request<{ pipelines: TelemetryPipelineSummary[] }>(`${BASE_PATH}/pipelines`)).pipelines,

  getPipeline: async (name: string): Promise<TelemetryPipelineDetail> =>
    (await request<{ pipeline: TelemetryPipelineDetail }>(pipelinePath(name))).pipeline,

  createPipeline: async (input: {
    name: string;
    configuration: string;
  }): Promise<TelemetryPipelineDetail> =>
    (
      await request<{ pipeline: TelemetryPipelineDetail }>(`${BASE_PATH}/pipelines`, {
        method: 'POST',
        body: input,
      })
    ).pipeline,

  /** `loaded` is the configuration that the page was opened with. */
  updatePipeline: async (
    name: string,
    edit: { configuration: string; loaded: string },
  ): Promise<TelemetryPipelineDetail> =>
    (
      await request<{ pipeline: TelemetryPipelineDetail }>(pipelinePath(name), {
        method: 'PUT',
        body: edit,
      })
    ).pipeline,

  deletePipeline: async (name: string): Promise<void> => {
    await request<void>(pipelinePath(name), { method: 'DELETE' });
  },

  validatePipeline: async (configuration: string): Promise<PipelineConfigurationError[]> =>
    (
      await request<{ errors: PipelineConfigurationError[] }>(`${BASE_PATH}/pipeline-validations`, {
        method: 'POST',
        body: { configuration },
      })
    ).errors,

  testPipeline: async (input: PipelineTestInput): Promise<PipelineTestResult[]> =>
    (
      await request<{ results: PipelineTestResult[] }>(`${BASE_PATH}/pipeline-tests`, {
        method: 'POST',
        body: input,
      })
    ).results,

  refreshPipeline: async (name: string): Promise<void> => {
    await request<void>(`${pipelinePath(name)}/refresh`, { method: 'POST' });
  },

  getTelemetryEnrichment: async (): Promise<TelemetryEnrichment> =>
    (await request<{ enrichment: TelemetryEnrichment }>(`${BASE_PATH}/enrichment`)).enrichment,

  setTelemetryEnrichment: async (running: boolean): Promise<TelemetryEnrichment> =>
    (
      await request<{ enrichment: TelemetryEnrichment }>(`${BASE_PATH}/enrichment`, {
        method: 'PUT',
        body: { running },
      })
    ).enrichment,

  getOTelEnrichment: async (): Promise<OTelEnrichment> =>
    (await request<{ otelEnrichment: OTelEnrichment }>(`${BASE_PATH}/otel-enrichment`))
      .otelEnrichment,

  setOTelEnrichment: async (input: OTelEnrichmentInput): Promise<OTelEnrichment> =>
    (
      await request<{ otelEnrichment: OTelEnrichment }>(`${BASE_PATH}/otel-enrichment`, {
        method: 'PUT',
        body: input,
      })
    ).otelEnrichment,

  listS3TableIntegrations: async (): Promise<S3TableIntegration[]> =>
    (await request<{ integrations: S3TableIntegration[] }>(S3_TABLE_INTEGRATIONS_PATH))
      .integrations,

  createS3TableIntegration: async (
    input: CreateS3TableIntegrationInput,
  ): Promise<S3TableIntegration> =>
    (
      await request<{ integration: S3TableIntegration }>(S3_TABLE_INTEGRATIONS_PATH, {
        method: 'POST',
        body: input,
      })
    ).integration,

  deleteS3TableIntegration: async (arn: string): Promise<void> => {
    await request<void>(`${S3_TABLE_INTEGRATIONS_PATH}/${encodeURIComponent(arn)}`, {
      method: 'DELETE',
    });
  },

  listS3TableIntegrationSources: async (
    integrationArn: string,
  ): Promise<S3TableIntegrationDataSource[]> =>
    (
      await request<{ sources: S3TableIntegrationDataSource[] }>(
        integrationSourcesPath(integrationArn),
      )
    ).sources,

  associateS3TableIntegrationSource: async (
    integrationArn: string,
    input: AssociateDataSourceInput,
  ): Promise<string> =>
    (
      await request<{ identifier: string }>(integrationSourcesPath(integrationArn), {
        method: 'POST',
        body: input,
      })
    ).identifier,

  disassociateS3TableIntegrationSource: async (
    integrationArn: string,
    identifier: string,
  ): Promise<void> => {
    await request<void>(
      `${integrationSourcesPath(integrationArn)}/${encodeURIComponent(identifier)}`,
      { method: 'DELETE' },
    );
  },
};
