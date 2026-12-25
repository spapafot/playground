import {
  type CloudWatchClient,
  GetOTelEnrichmentCommand,
  type OTelEnrichmentMetricSelector,
  StartOTelEnrichmentCommand,
  StopOTelEnrichmentCommand,
} from '@aws-sdk/client-cloudwatch';
import {
  GetTelemetryEnrichmentStatusCommand,
  type ObservabilityAdminClient,
  StartTelemetryEnrichmentCommand,
  StopTelemetryEnrichmentCommand,
} from '@aws-sdk/client-observabilityadmin';

import { assertLoadedState } from '../../shared/loaded-state.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';

const HTTP_NOT_FOUND = 404;
const RUNNING_STATUS = 'Running';

/** Resource tags for telemetry: Running, Stopped or Impaired. */
export interface TelemetryEnrichment {
  status: string;
  /** The Resource Explorer view that holds the tags, while it runs. */
  resourceExplorerViewArn: string | null;
}

export interface MetricSelector {
  namespace: string;
  /** Empty: every metric of the namespace. */
  metricNames: string[];
}

export interface OTelEnrichment {
  /** Running or Stopped. */
  status: string;
  enableTagEnrichment: boolean;
  includeFilters: MetricSelector[];
  excludeFilters: MetricSelector[];
  created: string | null;
  lastUpdated: string | null;
}

export interface OTelEnrichmentSettings {
  enableTagEnrichment: boolean;
  includeFilters: MetricSelector[];
  excludeFilters: MetricSelector[];
}

/** What the dialog was opened with. */
export interface LoadedOTelEnrichment extends OTelEnrichmentSettings {
  status: string;
}

function toSelectors(selectors: OTelEnrichmentMetricSelector[] | undefined): MetricSelector[] {
  return (selectors ?? []).map((selector) => ({
    namespace: selector.Namespace ?? '',
    metricNames: selector.MetricNames ?? [],
  }));
}

function toSdkSelectors(selectors: MetricSelector[]): OTelEnrichmentMetricSelector[] | undefined {
  if (selectors.length === 0) return undefined;
  return selectors.map((selector) => ({
    Namespace: selector.namespace,
    MetricNames: selector.metricNames.length > 0 ? selector.metricNames : undefined,
  }));
}

function isNeverStarted(error: unknown): boolean {
  const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
  return status === HTTP_NOT_FOUND;
}

/** Setup: resource tags on telemetry (ObservabilityAdmin) and OTel enrichment (CloudWatch). */
export function createTelemetrySetupService(
  getObservabilityAdmin: () => ObservabilityAdminClient,
  getCloudWatch: () => CloudWatchClient,
) {
  async function getTelemetryEnrichment(): Promise<TelemetryEnrichment> {
    try {
      const output = await getObservabilityAdmin().send(
        new GetTelemetryEnrichmentStatusCommand({}),
      );
      return {
        status: output.Status ?? 'Stopped',
        resourceExplorerViewArn: output.AwsResourceExplorerManagedViewArn ?? null,
      };
    } catch (error) {
      // Never turned on in this Region: the API answers "not found" instead of Stopped
      if (isNeverStarted(error)) return { status: 'Stopped', resourceExplorerViewArn: null };
      throw error;
    }
  }

  async function getOTelEnrichment(): Promise<OTelEnrichment> {
    const output = await getCloudWatch().send(new GetOTelEnrichmentCommand({}));
    return {
      status: output.Status ?? 'Stopped',
      enableTagEnrichment: output.EnableTagEnrichment ?? false,
      includeFilters: toSelectors(output.IncludeFilters),
      excludeFilters: toSelectors(output.ExcludeFilters),
      created: output.CreatedAt?.toISOString() ?? null,
      lastUpdated: output.UpdatedAt?.toISOString() ?? null,
    };
  }

  async function sendStart(settings: OTelEnrichmentSettings): Promise<void> {
    await getCloudWatch().send(
      new StartOTelEnrichmentCommand({
        EnableTagEnrichment: settings.enableTagEnrichment,
        IncludeFilters: toSdkSelectors(settings.includeFilters),
        ExcludeFilters: toSdkSelectors(settings.excludeFilters),
      }),
    );
  }

  return {
    getTelemetryEnrichment,
    getOTelEnrichment,

    async setTelemetryEnrichment(running: boolean): Promise<TelemetryEnrichment> {
      await getObservabilityAdmin().send(
        running ? new StartTelemetryEnrichmentCommand({}) : new StopTelemetryEnrichmentCommand({}),
      );
      return getTelemetryEnrichment();
    },

    /**
     * Starts enrichment with these settings, unless it was changed since the dialog read `loaded`.
     * A start while it runs keeps the old settings, so a change to running enrichment stops it
     * first. When the start is then refused, it runs again with the old settings.
     */
    async startOTelEnrichment(
      settings: OTelEnrichmentSettings,
      loaded?: LoadedOTelEnrichment,
    ): Promise<OTelEnrichment> {
      const current = await getOTelEnrichment();
      const { status, enableTagEnrichment, includeFilters, excludeFilters } = current;
      assertLoadedState('OTel enrichment', loaded, {
        status,
        enableTagEnrichment,
        includeFilters,
        excludeFilters,
      });
      await withReportedRollback('OTel enrichment is now off.', async (onFailure) => {
        if (status === RUNNING_STATUS) {
          await getCloudWatch().send(new StopOTelEnrichmentCommand({}));
          onFailure(() => sendStart(current));
        }
        await sendStart(settings);
      });
      return getOTelEnrichment();
    },

    async stopOTelEnrichment(): Promise<OTelEnrichment> {
      await getCloudWatch().send(new StopOTelEnrichmentCommand({}));
      return getOTelEnrichment();
    },
  };
}

export type TelemetrySetupService = ReturnType<typeof createTelemetrySetupService>;
