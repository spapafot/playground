import { request } from '../../../api/client';
import type {
  CreateTelemetryRuleInput,
  OTelEnrichment,
  OTelEnrichmentInput,
  PipelineConfigurationError,
  PipelineTestInput,
  PipelineTestResult,
  ResourceTelemetry,
  TelemetryEnrichment,
  TelemetryEvaluation,
  TelemetryPipelineDetail,
  TelemetryPipelineSummary,
  TelemetryRuleDetail,
  TelemetryRuleSettings,
  TelemetryRuleSummary,
} from './telemetry-types';

const BASE_PATH = '/cloudwatch/telemetry';

function rulePath(name: string): string {
  return `${BASE_PATH}/rules/${encodeURIComponent(name)}`;
}

function pipelinePath(name: string): string {
  return `${BASE_PATH}/pipelines/${encodeURIComponent(name)}`;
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

  updateRule: async (name: string, settings: TelemetryRuleSettings): Promise<TelemetryRuleDetail> =>
    (
      await request<{ rule: TelemetryRuleDetail }>(rulePath(name), {
        method: 'PUT',
        body: settings,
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

  updatePipeline: async (name: string, configuration: string): Promise<TelemetryPipelineDetail> =>
    (
      await request<{ pipeline: TelemetryPipelineDetail }>(pipelinePath(name), {
        method: 'PUT',
        body: { configuration },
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
};
