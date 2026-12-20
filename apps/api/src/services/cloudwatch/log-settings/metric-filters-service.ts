import {
  DeleteMetricFilterCommand,
  type MetricFilter as SdkMetricFilter,
  type MetricFilterMatchRecord,
  PutMetricFilterCommand,
  type StandardUnit,
  TestMetricFilterCommand,
  paginateDescribeMetricFilters,
} from '@aws-sdk/client-cloudwatch-logs';
import { alreadyExistsError, notFoundError } from '../cloudwatch-errors.js';
import { type LogSettingsClients, toIsoTime } from './log-settings-clients.js';

/** One metric filter with its single metric transformation, as the console creates them. */
export interface MetricFilter {
  name: string;
  logGroupName: string;
  filterPattern: string;
  metricNamespace: string;
  metricName: string;
  metricValue: string;
  /** Null when the filter publishes nothing for events that don't match. */
  defaultValue: number | null;
  unit: string | null;
  dimensions: Record<string, string>;
  applyOnTransformedLogs: boolean;
  creationTime: string | null;
}

export interface MetricFilterInput {
  name: string;
  filterPattern: string;
  metricNamespace: string;
  metricName: string;
  metricValue: string;
  defaultValue?: number | null;
  unit?: StandardUnit | null;
  dimensions?: Record<string, string>;
  applyOnTransformedLogs?: boolean;
}

export interface MetricFilterTestMatch {
  eventNumber: number;
  message: string;
  extractedValues: Record<string, string>;
}

export function toMetricFilter(filter: SdkMetricFilter): MetricFilter {
  const transformation = filter.metricTransformations?.[0];
  return {
    name: filter.filterName ?? '',
    logGroupName: filter.logGroupName ?? '',
    filterPattern: filter.filterPattern ?? '',
    metricNamespace: transformation?.metricNamespace ?? '',
    metricName: transformation?.metricName ?? '',
    metricValue: transformation?.metricValue ?? '',
    defaultValue: transformation?.defaultValue ?? null,
    unit: transformation?.unit ?? null,
    dimensions: transformation?.dimensions ?? {},
    applyOnTransformedLogs: filter.applyOnTransformedLogs ?? false,
    creationTime: toIsoTime(filter.creationTime),
  };
}

function toTestMatch(match: MetricFilterMatchRecord): MetricFilterTestMatch {
  return {
    eventNumber: match.eventNumber ?? 0,
    message: match.eventMessage ?? '',
    extractedValues: match.extractedValues ?? {},
  };
}

function hasDimensions(dimensions: Record<string, string> | undefined): boolean {
  return dimensions !== undefined && Object.keys(dimensions).length > 0;
}

export function createMetricFiltersService(clients: LogSettingsClients) {
  async function listMetricFilters(logGroupName: string): Promise<MetricFilter[]> {
    const filters: MetricFilter[] = [];
    const pages = paginateDescribeMetricFilters(
      { client: clients.logs(), stopOnSameToken: true },
      { logGroupName },
    );
    for await (const page of pages) {
      filters.push(...(page.metricFilters ?? []).map(toMetricFilter));
    }
    return filters;
  }

  async function findMetricFilter(logGroupName: string, name: string) {
    return (await listMetricFilters(logGroupName)).find((filter) => filter.name === name) ?? null;
  }

  async function putMetricFilter(logGroupName: string, input: MetricFilterInput): Promise<void> {
    await clients.logs().send(
      new PutMetricFilterCommand({
        logGroupName,
        filterName: input.name,
        filterPattern: input.filterPattern,
        applyOnTransformedLogs: input.applyOnTransformedLogs,
        metricTransformations: [
          {
            metricNamespace: input.metricNamespace,
            metricName: input.metricName,
            metricValue: input.metricValue,
            // The service refuses a default value together with dimensions
            defaultValue: hasDimensions(input.dimensions)
              ? undefined
              : (input.defaultValue ?? undefined),
            unit: input.unit ?? undefined,
            dimensions: hasDimensions(input.dimensions) ? input.dimensions : undefined,
          },
        ],
      }),
    );
  }

  async function getMetricFilter(logGroupName: string, name: string): Promise<MetricFilter> {
    const filter = await findMetricFilter(logGroupName, name);
    if (!filter) throw notFoundError(`The metric filter ${name} does not exist.`);
    return filter;
  }

  /** PutMetricFilter overwrites a filter of the same name, so creating checks first. */
  async function createMetricFilter(
    logGroupName: string,
    input: MetricFilterInput,
  ): Promise<MetricFilter> {
    if (await findMetricFilter(logGroupName, input.name)) {
      throw alreadyExistsError(`A metric filter named ${input.name} already exists.`);
    }
    await putMetricFilter(logGroupName, input);
    return getMetricFilter(logGroupName, input.name);
  }

  async function updateMetricFilter(
    logGroupName: string,
    input: MetricFilterInput,
  ): Promise<MetricFilter> {
    await getMetricFilter(logGroupName, input.name);
    await putMetricFilter(logGroupName, input);
    return getMetricFilter(logGroupName, input.name);
  }

  async function deleteMetricFilter(logGroupName: string, name: string): Promise<void> {
    await clients.logs().send(new DeleteMetricFilterCommand({ logGroupName, filterName: name }));
  }

  async function testMetricFilter(
    filterPattern: string,
    logEventMessages: string[],
  ): Promise<MetricFilterTestMatch[]> {
    const response = await clients
      .logs()
      .send(new TestMetricFilterCommand({ filterPattern, logEventMessages }));
    return (response.matches ?? []).map(toTestMatch);
  }

  return {
    listMetricFilters,
    getMetricFilter,
    createMetricFilter,
    updateMetricFilter,
    deleteMetricFilter,
    testMetricFilter,
  };
}

export type MetricFiltersService = ReturnType<typeof createMetricFiltersService>;
