import { isDeepStrictEqual } from 'node:util';
import {
  type CloudWatchClient,
  DeleteMetricStreamCommand,
  GetMetricStreamCommand,
  type GetMetricStreamOutput,
  ListTagsForResourceCommand,
  type MetricStreamEntry,
  type MetricStreamFilter,
  type MetricStreamOutputFormat,
  type MetricStreamStatisticsConfiguration,
  PutMetricStreamCommand,
  StartMetricStreamsCommand,
  StopMetricStreamsCommand,
  type Tag,
  TagResourceCommand,
  UntagResourceCommand,
  paginateListMetricStreams,
} from '@aws-sdk/client-cloudwatch';
import type { IAMClient } from '@aws-sdk/client-iam';
import { createServiceRole, deletePlaygroundServiceRole } from '../../shared/service-role.js';
import { mergeEdit } from '../../shared/merge-edit.js';
import { saveTags, type TagsChange } from '../../shared/save-tags.js';
import { alreadyExistsError, CloudwatchRequestError, notFoundError } from '../cloudwatch-errors.js';

export const METRIC_STREAM_OUTPUT_FORMATS = [
  'json',
  'opentelemetry1.0',
  'opentelemetry0.7',
] as const satisfies readonly MetricStreamOutputFormat[];
export type StreamOutputFormat = (typeof METRIC_STREAM_OUTPUT_FORMATS)[number];

/** "all": every metric; "include" and "exclude" use the namespace filters. */
export const METRIC_STREAM_FILTER_MODES = ['all', 'include', 'exclude'] as const;
export type StreamFilterMode = (typeof METRIC_STREAM_FILTER_MODES)[number];

export interface StreamNamespaceFilter {
  namespace: string;
  /** Empty: every metric of the namespace. */
  metricNames: string[];
}

export interface StreamAdditionalStatistics {
  namespace: string;
  metricName: string;
  /** Percentiles and the other extended statistics, such as "p99". */
  statistics: string[];
}

export interface MetricStreamSummary {
  name: string;
  arn: string;
  /** "running" or "stopped". */
  state: string;
  outputFormat: string;
  firehoseArn: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface MetricStreamDetail extends MetricStreamSummary {
  roleArn: string;
  filterMode: StreamFilterMode;
  filters: StreamNamespaceFilter[];
  additionalStatistics: StreamAdditionalStatistics[];
  tags: Record<string, string>;
}

/** The service that a metric stream's role must trust. */
export const METRIC_STREAMS_PRINCIPAL = 'streams.metrics.cloudwatch.amazonaws.com';
/** Marks the roles Playground makes, so only those are removed when a create fails. */
export const METRIC_STREAM_ROLE_DESCRIPTION =
  'Created by Playground for CloudWatch metric streams to write to Firehose';
const METRIC_STREAM_ROLE_POLICY = 'PlaygroundMetricStreamPolicy';
/**
 * Settings that depend on each other: the role writes to one Firehose stream, the mode says what
 * the filters mean, and the format limits the additional statistics.
 */
const STREAM_UNITS = [
  ['firehoseArn', 'role'],
  ['filterMode', 'filters'],
  ['outputFormat', 'additionalStatistics'],
] as const satisfies ReadonlyArray<ReadonlyArray<keyof MetricStreamSettings>>;
const ROLE_EXISTS_ERROR = 'EntityAlreadyExistsException';
/**
 * The name a taken role name is reported with, so the form can tell it from a taken stream name.
 * Not a ValidationException: the app's error mapper answers 409 for one that says "already
 * exists". An unknown name keeps the 400 it is given.
 */
export const ROLE_NAME_TAKEN_ERROR = 'RoleNameTakenException';
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_IMPLEMENTED = 501;

/** An existing role, or the name of a new one that Playground creates first. */
export type MetricStreamRole = { roleArn: string } | { newRoleName: string };

export interface MetricStreamInput {
  name: string;
  firehoseArn: string;
  roleArn: string;
  outputFormat: StreamOutputFormat;
  filterMode: StreamFilterMode;
  filters: StreamNamespaceFilter[];
  additionalStatistics: StreamAdditionalStatistics[];
}

export interface CreateMetricStreamInput extends Omit<MetricStreamInput, 'roleArn'> {
  role: MetricStreamRole;
  tags?: Record<string, string>;
}

type MetricStreamSettings = Omit<UpdateMetricStreamInput, 'name'>;

export interface UpdateMetricStreamInput extends Omit<MetricStreamInput, 'roleArn'> {
  role: MetricStreamRole;
}

/** Bounds the stream list. */
export const MAX_LISTED_STREAMS = 1000;

function toIsoTime(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function toMetricStreamSummary(entry: MetricStreamEntry): MetricStreamSummary {
  return {
    name: entry.Name ?? '',
    arn: entry.Arn ?? '',
    state: entry.State ?? '',
    outputFormat: entry.OutputFormat ?? '',
    firehoseArn: entry.FirehoseArn ?? '',
    createdAt: toIsoTime(entry.CreationDate),
    updatedAt: toIsoTime(entry.LastUpdateDate),
  };
}

function toNamespaceFilter(filter: MetricStreamFilter): StreamNamespaceFilter {
  return { namespace: filter.Namespace ?? '', metricNames: filter.MetricNames ?? [] };
}

function toAdditionalStatistics(
  configurations: readonly MetricStreamStatisticsConfiguration[],
): StreamAdditionalStatistics[] {
  return configurations.flatMap((configuration) =>
    (configuration.IncludeMetrics ?? []).map((metric) => ({
      namespace: metric.Namespace ?? '',
      metricName: metric.MetricName ?? '',
      statistics: configuration.AdditionalStatistics ?? [],
    })),
  );
}

export function toMetricStreamDetail(
  output: GetMetricStreamOutput,
  tags: Record<string, string>,
): MetricStreamDetail {
  const includeFilters = output.IncludeFilters ?? [];
  const excludeFilters = output.ExcludeFilters ?? [];
  const filterMode: StreamFilterMode =
    includeFilters.length > 0 ? 'include' : excludeFilters.length > 0 ? 'exclude' : 'all';
  return {
    name: output.Name ?? '',
    arn: output.Arn ?? '',
    state: output.State ?? '',
    outputFormat: output.OutputFormat ?? '',
    firehoseArn: output.FirehoseArn ?? '',
    createdAt: toIsoTime(output.CreationDate),
    updatedAt: toIsoTime(output.LastUpdateDate),
    roleArn: output.RoleArn ?? '',
    filterMode,
    filters: (filterMode === 'include' ? includeFilters : excludeFilters).map(toNamespaceFilter),
    additionalStatistics: toAdditionalStatistics(output.StatisticsConfigurations ?? []),
    tags,
  };
}

function toStreamSettings(stream: MetricStreamDetail): MetricStreamSettings {
  return {
    firehoseArn: stream.firehoseArn,
    role: { roleArn: stream.roleArn },
    outputFormat: stream.outputFormat as StreamOutputFormat,
    filterMode: stream.filterMode,
    filters: stream.filters,
    additionalStatistics: stream.additionalStatistics,
  };
}

interface PutStreamOptions {
  tags?: Record<string, string>;
  current?: GetMetricStreamOutput;
}

function toSdkTags(tags: Record<string, string>): Tag[] {
  return Object.entries(tags).map(([key, value]) => ({ Key: key, Value: value }));
}

function toSdkFilters(filters: readonly StreamNamespaceFilter[]): MetricStreamFilter[] {
  return filters.map((filter) => ({
    Namespace: filter.namespace,
    MetricNames: filter.metricNames.length > 0 ? filter.metricNames : undefined,
  }));
}

function isNotFound(error: unknown): boolean {
  return error instanceof Error && error.name === 'ResourceNotFoundException';
}

function isErrorNamed(error: unknown, name: string): boolean {
  return error instanceof Error && error.name === name;
}

/**
 * Metric streams. `getIamClient` creates the role a new stream writes to Firehose with; without
 * it, only existing roles can be used.
 */
export function createMetricStreamsService(
  getClient: () => CloudWatchClient,
  getIamClient?: () => IAMClient,
) {
  async function listStreams(): Promise<MetricStreamSummary[]> {
    const streams: MetricStreamSummary[] = [];
    const pages = paginateListMetricStreams({ client: getClient(), stopOnSameToken: true }, {});
    for await (const page of pages) {
      streams.push(...(page.Entries ?? []).map(toMetricStreamSummary));
      if (streams.length >= MAX_LISTED_STREAMS) break;
    }
    return streams.slice(0, MAX_LISTED_STREAMS);
  }

  async function findStream(name: string): Promise<GetMetricStreamOutput | null> {
    try {
      return await getClient().send(new GetMetricStreamCommand({ Name: name }));
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  async function getStoredStream(name: string): Promise<GetMetricStreamOutput> {
    const output = await findStream(name);
    // The emulator's own message for a missing stream is "UnknownError"
    if (!output) throw notFoundError(`The metric stream ${name} does not exist.`);
    return output;
  }

  async function getStream(name: string): Promise<MetricStreamDetail> {
    const output = await getStoredStream(name);
    const tagsResponse = await getClient().send(
      new ListTagsForResourceCommand({ ResourceARN: output.Arn }),
    );
    const tags = Object.fromEntries(
      (tagsResponse.Tags ?? []).map((tag) => [tag.Key ?? '', tag.Value ?? '']),
    );
    return toMetricStreamDetail(output, tags);
  }

  /**
   * PutMetricStream replaces the stream. `current` is the stored one for an update: the setting
   * that Playground has no field for stays, and so do the statistics as they were grouped.
   */
  async function putStream(
    input: MetricStreamInput,
    { tags, current }: PutStreamOptions,
  ): Promise<void> {
    const storedStatistics = current?.StatisticsConfigurations ?? [];
    const hasStoredStatistics = isDeepStrictEqual(
      toAdditionalStatistics(storedStatistics),
      input.additionalStatistics,
    );
    await getClient().send(
      new PutMetricStreamCommand({
        Name: input.name,
        FirehoseArn: input.firehoseArn,
        RoleArn: input.roleArn,
        OutputFormat: input.outputFormat,
        IncludeFilters: input.filterMode === 'include' ? toSdkFilters(input.filters) : undefined,
        ExcludeFilters: input.filterMode === 'exclude' ? toSdkFilters(input.filters) : undefined,
        StatisticsConfigurations: hasStoredStatistics
          ? storedStatistics
          : input.additionalStatistics.map((entry) => ({
              IncludeMetrics: [{ Namespace: entry.namespace, MetricName: entry.metricName }],
              AdditionalStatistics: entry.statistics,
            })),
        IncludeLinkedAccountsMetrics: current?.IncludeLinkedAccountsMetrics,
        Tags: tags ? toSdkTags(tags) : undefined,
      }),
    );
  }

  function requireIam(): IAMClient {
    if (!getIamClient) {
      throw new CloudwatchRequestError(
        'UNSUPPORTED',
        'Playground cannot create a role for metric streams. Choose an existing role.',
        HTTP_NOT_IMPLEMENTED,
      );
    }
    return getIamClient();
  }

  /**
   * The role to send: an existing one, or a new role that trusts metric streams and may write to
   * the stream's Firehose stream. `createdRoles` collects the roles to remove if the put fails.
   */
  async function resolveRole(
    role: MetricStreamRole,
    firehoseArn: string,
    createdRoles: string[],
  ): Promise<string> {
    if ('roleArn' in role) return role.roleArn;
    try {
      const created = await createServiceRole(requireIam(), {
        roleName: role.newRoleName,
        servicePrincipal: METRIC_STREAMS_PRINCIPAL,
        description: METRIC_STREAM_ROLE_DESCRIPTION,
        policyName: METRIC_STREAM_ROLE_POLICY,
        statements: [
          {
            Effect: 'Allow',
            Action: ['firehose:PutRecord', 'firehose:PutRecordBatch'],
            Resource: firehoseArn,
          },
        ],
      });
      createdRoles.push(role.newRoleName);
      return created.arn;
    } catch (error) {
      if (isErrorNamed(error, ROLE_EXISTS_ERROR)) {
        // A taken name belongs to another role, which stays
        throw new CloudwatchRequestError(
          ROLE_NAME_TAKEN_ERROR,
          `A role named ${role.newRoleName} already exists. Choose it as an existing role or enter another name.`,
          HTTP_BAD_REQUEST,
        );
      }
      // The role exists when only its policy failed
      createdRoles.push(role.newRoleName);
      throw error;
    }
  }

  async function removeCreatedRoles(roleNames: readonly string[]): Promise<void> {
    // Clean-up is best effort: the create's own error is the one to report
    for (const roleName of roleNames) {
      await deletePlaygroundServiceRole(
        requireIam(),
        roleName,
        METRIC_STREAM_ROLE_DESCRIPTION,
      ).catch(() => undefined);
    }
  }

  async function putWithRole(
    input: CreateMetricStreamInput | UpdateMetricStreamInput,
    options: PutStreamOptions,
  ): Promise<void> {
    const createdRoles: string[] = [];
    try {
      const roleArn = await resolveRole(input.role, input.firehoseArn, createdRoles);
      await putStream({ ...input, roleArn }, options);
    } catch (error) {
      await removeCreatedRoles(createdRoles);
      throw error;
    }
  }

  /** PutMetricStream overwrites a stream of the same name, so creating checks first. */
  async function createStream(input: CreateMetricStreamInput): Promise<MetricStreamDetail> {
    if (await findStream(input.name)) {
      throw alreadyExistsError(`A metric stream named ${input.name} already exists.`);
    }
    await putWithRole(input, { tags: input.tags });
    return getStream(input.name);
  }

  /**
   * With `loaded`, the settings that the form was opened with, only what differs from them
   * changes.
   */
  async function updateStream(
    name: string,
    edited: MetricStreamSettings,
    loaded?: MetricStreamSettings,
  ): Promise<MetricStreamDetail> {
    const stored = await getStoredStream(name);
    const current = toStreamSettings(toMetricStreamDetail(stored, {}));
    const settings = mergeEdit(
      `The metric stream ${name}`,
      { current, edited, loaded },
      { units: STREAM_UNITS },
    );
    await putWithRole({ ...settings, name }, { current: stored });
    return getStream(name);
  }

  /** DeleteMetricStream succeeds for a missing name, so its existence is checked first. */
  async function deleteStream(name: string): Promise<void> {
    await getStream(name);
    await getClient().send(new DeleteMetricStreamCommand({ Name: name }));
  }

  async function setRunning(name: string, running: boolean): Promise<void> {
    await getStream(name);
    const command = running
      ? new StartMetricStreamsCommand({ Names: [name] })
      : new StopMetricStreamsCommand({ Names: [name] });
    await getClient().send(command);
  }

  async function setTags(name: string, change: TagsChange): Promise<void> {
    const { arn, tags: current } = await getStream(name);
    await saveTags(current, change, {
      remove: (keys) =>
        getClient().send(new UntagResourceCommand({ ResourceARN: arn, TagKeys: keys })),
      set: (tags) =>
        getClient().send(new TagResourceCommand({ ResourceARN: arn, Tags: toSdkTags(tags) })),
    });
  }

  return { listStreams, getStream, createStream, updateStream, deleteStream, setRunning, setTags };
}

export type MetricStreamsService = ReturnType<typeof createMetricStreamsService>;
