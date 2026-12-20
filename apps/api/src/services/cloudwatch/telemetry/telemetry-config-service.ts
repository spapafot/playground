import {
  GetTelemetryEvaluationStatusCommand,
  type ObservabilityAdminClient,
  paginateListResourceTelemetry,
  StartTelemetryEvaluationCommand,
  StopTelemetryEvaluationCommand,
  type TelemetryConfiguration,
} from '@aws-sdk/client-observabilityadmin';

/** NOT_STARTED, STARTING, RUNNING, STOPPING, STOPPED, FAILED_START or FAILED_STOP. */
export interface TelemetryEvaluation {
  status: string;
  failureReason: string | null;
}

export interface ResourceTelemetry {
  resourceType: string;
  resourceIdentifier: string;
  /** VPC_FLOW_LOGS, for example; null when the resource has one kind of telemetry. */
  sourceType: string | null;
  /** Enabled, Disabled or NotApplicable for each of Logs, Metrics, Traces and Insights. */
  telemetry: Record<string, string>;
  tags: Record<string, string>;
  lastUpdated: string | null;
}

export function toResourceTelemetry(configuration: TelemetryConfiguration): ResourceTelemetry {
  return {
    resourceType: configuration.ResourceType ?? '',
    resourceIdentifier: configuration.ResourceIdentifier ?? '',
    sourceType: configuration.TelemetrySourceType ?? null,
    telemetry: { ...configuration.TelemetryConfigurationState },
    tags: configuration.ResourceTags ?? {},
    lastUpdated:
      configuration.LastUpdateTimeStamp === undefined
        ? null
        : new Date(configuration.LastUpdateTimeStamp).toISOString(),
  };
}

/** Telemetry config: the account's telemetry evaluation and the resources it reports on. */
export function createTelemetryConfigService(getClient: () => ObservabilityAdminClient) {
  async function getEvaluation(): Promise<TelemetryEvaluation> {
    const output = await getClient().send(new GetTelemetryEvaluationStatusCommand({}));
    return { status: output.Status ?? 'NOT_STARTED', failureReason: output.FailureReason ?? null };
  }

  return {
    getEvaluation,

    /** The emulator runs one Region, so evaluation is turned on for this Region only. */
    async setEvaluation(running: boolean): Promise<TelemetryEvaluation> {
      await getClient().send(
        running ? new StartTelemetryEvaluationCommand({}) : new StopTelemetryEvaluationCommand({}),
      );
      return getEvaluation();
    },

    async listResources(): Promise<ResourceTelemetry[]> {
      const resources: ResourceTelemetry[] = [];
      for await (const page of paginateListResourceTelemetry({ client: getClient() }, {})) {
        resources.push(...(page.TelemetryConfigurations ?? []).map(toResourceTelemetry));
      }
      return resources;
    },
  };
}

export type TelemetryConfigService = ReturnType<typeof createTelemetryConfigService>;
