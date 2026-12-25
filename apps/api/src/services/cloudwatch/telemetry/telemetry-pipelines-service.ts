import {
  type ConfigurationSummary,
  CreateTelemetryPipelineCommand,
  DeleteTelemetryPipelineCommand,
  GetTelemetryPipelineCommand,
  type ObservabilityAdminClient,
  paginateListTelemetryPipelines,
  type PipelineOutput,
  type RecordFormat,
  type SignalType,
  StartTelemetryPipelineRefreshCommand,
  type TelemetryPipelineSummary,
  TestTelemetryPipelineCommand,
  UpdateTelemetryPipelineCommand,
  ValidateTelemetryPipelineConfigurationCommand,
  type ValidationError,
} from '@aws-sdk/client-observabilityadmin';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { CloudwatchRequestError } from '../cloudwatch-errors.js';

const HTTP_BAD_REQUEST = 400;

export interface PipelineConfigurationError {
  message: string;
  /** Where in the configuration, for example "root" or "pipeline.source"; null when unknown. */
  field: string | null;
}

export interface TelemetryPipelineSummaryDto {
  name: string;
  arn: string;
  /** CREATING, ACTIVE, UPDATING, DELETING, CREATE_FAILED or UPDATE_FAILED. */
  status: string;
  sources: string[];
  processorCount: number;
  sinks: string[];
  created: string | null;
  lastUpdated: string | null;
}

export interface TelemetryPipelineDetail extends TelemetryPipelineSummaryDto {
  statusReason: string | null;
  /** The pipeline configuration as YAML (or JSON). */
  configuration: string;
  processors: string[];
  /** When the last refresh of its sources started; null before the first refresh. */
  lastRefreshed: string | null;
  /** Active and discovered sources, reported after a refresh. */
  sourceProgress: { active: number; total: number } | null;
}

export interface PipelineTestInput {
  configuration: string;
  recordFormat: RecordFormat;
  signalType: SignalType;
  /** The data of each sample record. */
  records: string[];
}

export interface PipelineTestResult {
  /** The record as the processors left it; null when processing failed. */
  record: { data: string; format: string | null } | null;
  error: string | null;
}

function isoDate(epochMillis: number | undefined): string | null {
  return epochMillis === undefined ? null : new Date(epochMillis).toISOString();
}

function summaryParts(summary: ConfigurationSummary | undefined) {
  return {
    sources: (summary?.Sources ?? []).flatMap((source) => (source.Type ? [source.Type] : [])),
    processorCount: summary?.ProcessorCount ?? 0,
    sinks: summary?.Sinks ?? [],
  };
}

export function toPipelineSummary(summary: TelemetryPipelineSummary): TelemetryPipelineSummaryDto {
  return {
    name: summary.Name ?? '',
    arn: summary.Arn ?? '',
    status: summary.Status ?? '',
    ...summaryParts(summary.ConfigurationSummary),
    created: isoDate(summary.CreatedTimeStamp),
    lastUpdated: isoDate(summary.LastUpdateTimeStamp),
  };
}

function toTestResult(output: PipelineOutput): PipelineTestResult {
  return {
    record: output.Record
      ? { data: output.Record.Data ?? '', format: output.Record.Type ?? null }
      : null,
    error: output.Error ? (output.Error.Message ?? '') : null,
  };
}

function toConfigurationError(error: ValidationError): PipelineConfigurationError {
  const fieldMap = error.FieldMap ?? {};
  return { message: error.Message ?? '', field: fieldMap.path ?? fieldMap.name ?? null };
}

/** Telemetry pipelines, named by their name (the API also takes the ARN). */
export function createTelemetryPipelinesService(getClient: () => ObservabilityAdminClient) {
  async function validateConfiguration(body: string): Promise<PipelineConfigurationError[]> {
    const output = await getClient().send(
      new ValidateTelemetryPipelineConfigurationCommand({ Configuration: { Body: body } }),
    );
    return (output.Errors ?? []).map(toConfigurationError);
  }

  /**
   * The emulator creates and updates pipelines with any configuration, so Playground checks it
   * first and refuses a defective one, as AWS does.
   */
  async function assertValidConfiguration(body: string): Promise<void> {
    const errors = await validateConfiguration(body);
    if (errors.length === 0) return;
    const details = errors.map((error) => error.message).join(' ');
    throw new CloudwatchRequestError(
      'ValidationException',
      `The pipeline configuration is not valid. ${details}`,
      HTTP_BAD_REQUEST,
    );
  }

  async function getPipeline(name: string): Promise<TelemetryPipelineDetail> {
    const { Pipeline: pipeline } = await getClient().send(
      new GetTelemetryPipelineCommand({ PipelineIdentifier: name }),
    );
    return {
      ...toPipelineSummary(pipeline ?? {}),
      statusReason: pipeline?.StatusReason?.Description ?? null,
      configuration: pipeline?.Configuration?.Body ?? '',
      processors: pipeline?.ConfigurationSummary?.Processors ?? [],
      lastRefreshed: isoDate(pipeline?.LastRefreshTimeStamp),
      sourceProgress: pipeline?.SourceProgress
        ? {
            active: pipeline.SourceProgress.Active ?? 0,
            total: pipeline.SourceProgress.Total ?? 0,
          }
        : null,
    };
  }

  return {
    validateConfiguration,
    getPipeline,

    async listPipelines(): Promise<TelemetryPipelineSummaryDto[]> {
      const pipelines: TelemetryPipelineSummaryDto[] = [];
      for await (const page of paginateListTelemetryPipelines({ client: getClient() }, {})) {
        pipelines.push(...(page.PipelineSummaries ?? []).map(toPipelineSummary));
      }
      return pipelines;
    },

    async createPipeline(name: string, configuration: string): Promise<TelemetryPipelineDetail> {
      await assertValidConfiguration(configuration);
      await getClient().send(
        new CreateTelemetryPipelineCommand({ Name: name, Configuration: { Body: configuration } }),
      );
      return getPipeline(name);
    },

    /** `loaded` is the configuration that the page was opened with. */
    async updatePipeline(
      name: string,
      configuration: string,
      loaded?: string,
    ): Promise<TelemetryPipelineDetail> {
      await assertValidConfiguration(configuration);
      if (loaded !== undefined) {
        const current = await getPipeline(name);
        assertLoadedState(`The pipeline ${name}`, loaded, current.configuration);
      }
      await getClient().send(
        new UpdateTelemetryPipelineCommand({
          PipelineIdentifier: name,
          Configuration: { Body: configuration },
        }),
      );
      return getPipeline(name);
    },

    /** Runs sample records through the processors of a configuration; nothing is stored. */
    async testPipeline(input: PipelineTestInput): Promise<PipelineTestResult[]> {
      await assertValidConfiguration(input.configuration);
      const output = await getClient().send(
        new TestTelemetryPipelineCommand({
          Configuration: { Body: input.configuration },
          SignalType: input.signalType,
          Records: input.records.map((data) => ({ Data: data, Type: input.recordFormat })),
        }),
      );
      return (output.Results ?? []).map(toTestResult);
    },

    /** Re-discovers the pipeline's sources; AWS allows it while Active or Update failed. */
    async refreshPipeline(name: string): Promise<void> {
      await getClient().send(
        new StartTelemetryPipelineRefreshCommand({ PipelineIdentifier: name }),
      );
    },

    async deletePipeline(name: string): Promise<void> {
      await getClient().send(new DeleteTelemetryPipelineCommand({ PipelineIdentifier: name }));
    },
  };
}

export type TelemetryPipelinesService = ReturnType<typeof createTelemetryPipelinesService>;
