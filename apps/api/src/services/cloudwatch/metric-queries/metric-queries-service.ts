import {
  type CloudWatchClient,
  DeleteMetricDataQueryDefinitionCommand,
  GetMetricDataQueryDefinitionCommand,
  type GetMetricDataQueryDefinitionOutput,
  type MetricDataQueryDefinitionSummary,
  PutMetricDataQueryDefinitionCommand,
  type QueryType,
  paginateListMetricDataQueryDefinitions,
} from '@aws-sdk/client-cloudwatch';
import { assertNotChangedByBoth, mergeEdit } from '../../shared/merge-edit.js';
import { notFoundError } from '../cloudwatch-errors.js';

/** Query Studio's languages, as metric data query definitions store them. */
export const METRIC_QUERY_TYPES = [
  'SQL',
  'PROMQL',
  'METRIC_MATH',
] as const satisfies readonly QueryType[];
export type MetricQueryType = (typeof METRIC_QUERY_TYPES)[number];

/** Bounds the saved query list; the console shows them all in one panel. */
export const MAX_LISTED_QUERY_DEFINITIONS = 1000;

export interface MetricQuerySummary {
  id: string;
  /** "team/web/latency": the folders and the name. */
  path: string;
  type: string;
  updatedAt: string | null;
}

export interface MetricQueryDefinition extends MetricQuerySummary {
  arn: string;
  expression: string;
  createdAt: string | null;
}

export interface MetricQueryInput {
  path: string;
  expression: string;
  type: MetricQueryType;
}

/** A definition's settings as they are stored: the type can be one that Query Studio lacks. */
export interface StoredMetricQuery {
  path: string;
  expression: string;
  type: string;
}

function toIsoTime(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function toMetricQuerySummary(item: MetricDataQueryDefinitionSummary): MetricQuerySummary {
  return {
    id: item.Id ?? '',
    path: item.Path ?? '',
    type: item.Type ?? '',
    updatedAt: toIsoTime(item.UpdatedAt),
  };
}

export function toMetricQueryDefinition(
  output: GetMetricDataQueryDefinitionOutput,
): MetricQueryDefinition {
  return {
    id: output.Id ?? '',
    arn: output.Arn ?? '',
    path: output.Path ?? '',
    type: output.Type ?? '',
    expression: output.Expression ?? '',
    createdAt: toIsoTime(output.CreatedAt),
    updatedAt: toIsoTime(output.UpdatedAt),
  };
}

function isNotFound(error: unknown): boolean {
  return error instanceof Error && error.name === 'ResourceNotFoundException';
}

/** Query Studio's saved queries: CloudWatch metric data query definitions. */
export function createMetricQueriesService(getClient: () => CloudWatchClient) {
  async function listQueries(): Promise<MetricQuerySummary[]> {
    const queries: MetricQuerySummary[] = [];
    const pages = paginateListMetricDataQueryDefinitions(
      { client: getClient(), stopOnSameToken: true },
      {},
    );
    for await (const page of pages) {
      queries.push(...(page.Items ?? []).map(toMetricQuerySummary));
      if (queries.length >= MAX_LISTED_QUERY_DEFINITIONS) break;
    }
    return queries
      .slice(0, MAX_LISTED_QUERY_DEFINITIONS)
      .sort((first, second) => first.path.localeCompare(second.path));
  }

  async function getQuery(id: string): Promise<MetricQueryDefinition> {
    try {
      const output = await getClient().send(new GetMetricDataQueryDefinitionCommand({ Id: id }));
      return toMetricQueryDefinition(output);
    } catch (error) {
      // The emulator's own message is "UnknownError"
      if (isNotFound(error)) throw notFoundError(`The saved query ${id} does not exist.`);
      throw error;
    }
  }

  /** A path that is taken answers 409 ConflictException from CloudWatch itself. */
  async function createQuery(input: MetricQueryInput): Promise<MetricQueryDefinition> {
    const output = await getClient().send(
      new PutMetricDataQueryDefinitionCommand({
        Path: input.path,
        Expression: input.expression,
        Type: input.type,
      }),
    );
    return getQuery(output.Id ?? '');
  }

  /**
   * Saves what changed since `loaded`: a rename keeps the expression that somebody else saved
   * meanwhile. PutMetricDataQueryDefinition with an Id would create a new definition for a
   * missing one, so the stored one is read first.
   */
  async function updateQuery(
    id: string,
    edited: MetricQueryInput,
    loaded?: StoredMetricQuery,
  ): Promise<MetricQueryDefinition> {
    const { path, expression, type } = await getQuery(id);
    const current: StoredMetricQuery = { path, expression, type };
    assertNotChangedByBoth(`The query ${path}`, { current, edited, loaded }, [
      ['expression', 'type'],
    ]);
    const input = mergeEdit<StoredMetricQuery>(current, edited, loaded);
    await getClient().send(
      new PutMetricDataQueryDefinitionCommand({
        Id: id,
        Path: input.path,
        Expression: input.expression,
        Type: input.type as QueryType,
      }),
    );
    return getQuery(id);
  }

  /** Deleting a missing definition succeeds, so its existence is checked first. */
  async function deleteQuery(id: string): Promise<void> {
    await getQuery(id);
    await getClient().send(new DeleteMetricDataQueryDefinitionCommand({ Id: id }));
  }

  return { listQueries, getQuery, createQuery, updateQuery, deleteQuery };
}

export type MetricQueriesService = ReturnType<typeof createMetricQueriesService>;
