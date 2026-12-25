import {
  DeleteMetricFilterCommand,
  type MetricFilter as SdkMetricFilter,
  type MetricFilterMatchRecord,
  PutMetricFilterCommand,
  type StandardUnit,
  TestMetricFilterCommand,
  paginateDescribeMetricFilters,
} from '@aws-sdk/client-cloudwatch-logs';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { assertNotChangedByBoth, mergeEdit } from '../../shared/merge-edit.js';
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

/** Name a metric only together. */
const METRIC_FIELDS = ['metricNamespace', 'metricName'] as const;

/** What the form edits. The name of a filter can't change. */
export interface MetricFilterSettings {
  filterPattern: string;
  metricNamespace: string;
  metricName: string;
  metricValue: string;
  defaultValue?: number | null;
  unit?: StandardUnit | null;
  dimensions?: Record<string, string>;
  applyOnTransformedLogs?: boolean;
}

export interface MetricFilterInput extends MetricFilterSettings {
  name: string;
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

function toSettings(filter: SdkMetricFilter): MetricFilterSettings {
  const { filterPattern, metricNamespace, metricName, metricValue, defaultValue, dimensions } =
    toMetricFilter(filter);
  const unit = filter.metricTransformations?.[0]?.unit ?? null;
  return {
    filterPattern,
    metricNamespace,
    metricName,
    metricValue,
    defaultValue,
    unit,
    dimensions,
  };
}

function hasDefaultValue(settings: MetricFilterSettings): boolean {
  return settings.defaultValue !== undefined && settings.defaultValue !== null;
}

function missingFilterError(name: string): Error {
  return notFoundError(`The metric filter ${name} does not exist.`);
}

function hasDimensions(dimensions: Record<string, string> | undefined): boolean {
  return dimensions !== undefined && Object.keys(dimensions).length > 0;
}

export function createMetricFiltersService(clients: LogSettingsClients) {
  async function describeFilters(logGroupName: string): Promise<SdkMetricFilter[]> {
    const filters: SdkMetricFilter[] = [];
    const pages = paginateDescribeMetricFilters(
      { client: clients.logs(), stopOnSameToken: true },
      { logGroupName },
    );
    for await (const page of pages) {
      filters.push(...(page.metricFilters ?? []));
    }
    return filters;
  }

  async function listMetricFilters(logGroupName: string): Promise<MetricFilter[]> {
    return (await describeFilters(logGroupName)).map(toMetricFilter);
  }

  async function findMetricFilter(logGroupName: string, name: string) {
    return (await listMetricFilters(logGroupName)).find((filter) => filter.name === name) ?? null;
  }

  /** Settings of the `current` filter that the form doesn't have stay. */
  async function putMetricFilter(
    logGroupName: string,
    input: MetricFilterInput,
    current: SdkMetricFilter = {},
  ): Promise<void> {
    const stored = { ...current };
    delete stored.creationTime;
    await clients.logs().send(
      new PutMetricFilterCommand({
        ...stored,
        logGroupName,
        filterName: input.name,
        filterPattern: input.filterPattern,
        applyOnTransformedLogs: input.applyOnTransformedLogs ?? stored.applyOnTransformedLogs,
        metricTransformations: [
          {
            ...stored.metricTransformations?.[0],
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
    if (!filter) throw missingFilterError(name);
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

  /**
   * Saves what differs from `loaded`, the settings that the form was opened with. Without it, for
   * other clients of the API, the filter gets all of `edited`.
   */
  async function updateMetricFilter(
    logGroupName: string,
    name: string,
    edited: MetricFilterSettings,
    loaded?: MetricFilterSettings,
  ): Promise<MetricFilter> {
    const stored = (await describeFilters(logGroupName)).find((item) => item.filterName === name);
    if (!stored) throw missingFilterError(name);
    const subject = `The metric filter ${name}`;
    const current = toSettings(stored);
    assertNotChangedByBoth(subject, { current, edited, loaded }, [METRIC_FIELDS, 'dimensions']);
    const settings = mergeEdit(current, edited, loaded);
    // The user set one of the two and somebody else the other, and a filter can't have both
    if (loaded && hasDefaultValue(settings) && hasDimensions(settings.dimensions)) {
      throw changedSinceOpenedError(subject);
    }
    await putMetricFilter(logGroupName, { ...settings, name }, stored);
    return getMetricFilter(logGroupName, name);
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
