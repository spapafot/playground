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
  TagResourceCommand,
  UntagResourceCommand,
  paginateListMetricStreams,
} from '@aws-sdk/client-cloudwatch';
import type { IAMClient } from '@aws-sdk/client-iam';
import { createServiceRole, deletePlaygroundServiceRole } from '../../shared/service-role.js';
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

  async function getStream(name: string): Promise<MetricStreamDetail> {
    const output = await findStream(name);
    // The emulator's own message for a missing stream is "UnknownError"
    if (!output) throw notFoundError(`The metric stream ${name} does not exist.`);
    const tagsResponse = await getClient().send(
      new ListTagsForResourceCommand({ ResourceARN: output.Arn }),
    );
    const tags = Object.fromEntries(
      (tagsResponse.Tags ?? []).map((tag) => [tag.Key ?? '', tag.Value ?? '']),
    );
    return toMetricStreamDetail(output, tags);
  }

  async function putStream(input: MetricStreamInput, tags?: Record<string, string>): Promise<void> {
    await getClient().send(
      new PutMetricStreamCommand({
        Name: input.name,
        FirehoseArn: input.firehoseArn,
        RoleArn: input.roleArn,
        OutputFormat: input.outputFormat,
        IncludeFilters: input.filterMode === 'include' ? toSdkFilters(input.filters) : undefined,
        ExcludeFilters: input.filterMode === 'exclude' ? toSdkFilters(input.filters) : undefined,
        StatisticsConfigurations: input.additionalStatistics.map((entry) => ({
          IncludeMetrics: [{ Namespace: entry.namespace, MetricName: entry.metricName }],
          AdditionalStatistics: entry.statistics,
        })),
        Tags: tags
          ? Object.entries(tags).map(([key, value]) => ({ Key: key, Value: value }))
          : undefined,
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
    tags?: Record<string, string>,
  ): Promise<void> {
    const createdRoles: string[] = [];
    try {
      const roleArn = await resolveRole(input.role, input.firehoseArn, createdRoles);
      await putStream({ ...input, roleArn }, tags);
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
    await putWithRole(input, input.tags);
    return getStream(input.name);
  }

  async function updateStream(input: UpdateMetricStreamInput): Promise<MetricStreamDetail> {
    await getStream(input.name);
    await putWithRole(input);
    return getStream(input.name);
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

  /** Replaces the whole tag set: removed keys are untagged, the rest are (re)tagged. */
  async function setTags(name: string, tags: Record<string, string>): Promise<void> {
    const stream = await getStream(name);
    const removedKeys = Object.keys(stream.tags).filter((key) => !(key in tags));
    if (removedKeys.length > 0) {
      await getClient().send(
        new UntagResourceCommand({ ResourceARN: stream.arn, TagKeys: removedKeys }),
      );
    }
    const entries = Object.entries(tags);
    if (entries.length > 0) {
      await getClient().send(
        new TagResourceCommand({
          ResourceARN: stream.arn,
          Tags: entries.map(([key, value]) => ({ Key: key, Value: value })),
        }),
      );
    }
  }

  return { listStreams, getStream, createStream, updateStream, deleteStream, setRunning, setTags };
}

export type MetricStreamsService = ReturnType<typeof createMetricStreamsService>;
