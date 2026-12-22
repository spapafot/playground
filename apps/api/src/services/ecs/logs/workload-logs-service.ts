import { createLogsService, type LogsService } from '../../cloudwatch/logs/logs-service.js';
import {
  describeTaskSetup,
  type ContainerLogConfiguration,
  type TaskSetup,
} from '../container-setup.js';
import type { EcsContext } from '../ecs-context.js';
import { getService } from '../services/services-service.js';
import { getTask, listTasks } from '../tasks/tasks-service.js';

/** FilterLogEvents reads at most 100 named streams. */
const MAX_LOG_STREAMS = 100;

export interface WorkloadLogsQuery {
  /** One container's events; without it, those of every container that logs to CloudWatch. */
  containerName?: string;
  filterPattern?: string;
  startTime?: number;
  endTime?: number;
  nextToken?: string;
  limit?: number;
}

export interface WorkloadLogEvent {
  id: string;
  timestamp: string;
  message: string;
  containerName: string;
  taskId: string;
  logGroupName: string;
  logStreamName: string;
}

export interface WorkloadLogsPage {
  /** Oldest first, as FilterLogEvents answers them. */
  events: WorkloadLogEvent[];
  nextToken: string | null;
}

interface ContainerLogSource extends ContainerLogConfiguration {
  containerName: string;
}

interface LogStream {
  containerName: string;
  taskId: string;
}

/** The streams to read, by log group and then by stream name. */
type StreamsByGroup = Map<string, Map<string, LogStream>>;

const EMPTY_PAGE: WorkloadLogsPage = { events: [], nextToken: null };

function isMissing(error: unknown): boolean {
  return error instanceof Error && error.name === 'ResourceNotFoundException';
}

function toLogSources(setup: TaskSetup | null, containerName: string | undefined) {
  return (setup?.containers ?? []).flatMap((container): ContainerLogSource[] =>
    container.logConfiguration && (!containerName || container.name === containerName)
      ? [{ ...container.logConfiguration, containerName: container.name }]
      : [],
  );
}

/** The names of a container's streams; none while the log group does not exist. */
async function listStreamNames(
  logs: LogsService,
  logGroupName: string,
  prefix: string,
): Promise<Set<string>> {
  const names = new Set<string>();
  let nextToken: string | undefined;
  try {
    do {
      const page = await logs.listLogStreams(logGroupName, { prefix, nextToken });
      for (const stream of page.logStreams) names.add(stream.name);
      nextToken = page.nextToken ?? undefined;
    } while (nextToken);
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
  return names;
}

/**
 * The existing streams of the given tasks, newest task first. FilterLogEvents refuses the whole
 * request when one named stream does not exist, and a container that wrote nothing has none.
 */
async function findStreams(
  logs: LogsService,
  sources: ContainerLogSource[],
  taskIds: string[],
): Promise<StreamsByGroup> {
  const streams: StreamsByGroup = new Map();
  const onlyTaskId = taskIds.length === 1 ? (taskIds[0] ?? '') : '';
  await Promise.all(
    sources.map(async ({ containerName, logGroupName, streamPrefix }) => {
      const names = await listStreamNames(logs, logGroupName, `${streamPrefix}${onlyTaskId}`);
      const group = streams.get(logGroupName) ?? new Map<string, LogStream>();
      for (const taskId of taskIds) {
        const name = `${streamPrefix}${taskId}`;
        if (names.has(name) && group.size < MAX_LOG_STREAMS) {
          group.set(name, { containerName, taskId });
        }
      }
      if (group.size > 0) streams.set(logGroupName, group);
    }),
  );
  return streams;
}

type GroupTokens = Record<string, string>;

/** The page token of several log groups at once: each group's own token by its name. */
export function encodeTokens(tokens: GroupTokens): string | null {
  return Object.keys(tokens).length > 0
    ? Buffer.from(JSON.stringify(tokens)).toString('base64url')
    : null;
}

export function decodeTokens(token: string): GroupTokens {
  const invalid = () =>
    Object.assign(new Error('The specified nextToken is invalid.'), {
      name: 'InvalidParameterException',
      $metadata: { httpStatusCode: 400 },
    });
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
  } catch {
    throw invalid();
  }
  if (typeof parsed !== 'object' || parsed === null) throw invalid();
  const entries = Object.entries(parsed);
  if (!entries.every(([, value]) => typeof value === 'string')) throw invalid();
  return Object.fromEntries(entries) as GroupTokens;
}

async function readEvents(
  context: EcsContext,
  setup: TaskSetup | null,
  taskIds: string[],
  query: WorkloadLogsQuery,
): Promise<WorkloadLogsPage> {
  const { containerName, nextToken, ...options } = query;
  const logs = createLogsService(context.logs);
  const sources = toLogSources(setup, containerName);
  if (sources.length === 0 || taskIds.length === 0) return EMPTY_PAGE;

  const tokens = nextToken ? decodeTokens(nextToken) : null;
  const groups = [...(await findStreams(logs, sources, taskIds))].filter(
    // A later page skips the groups that had no more events
    ([logGroupName]) => !tokens || tokens[logGroupName] !== undefined,
  );
  const nextTokens: GroupTokens = {};
  const pages = await Promise.all(
    groups.map(async ([logGroupName, streams]) => {
      const page = await logs.filterLogEvents(logGroupName, {
        ...options,
        logStreamNames: [...streams.keys()],
        nextToken: tokens?.[logGroupName],
      });
      if (page.nextToken) nextTokens[logGroupName] = page.nextToken;
      return page.events.map((event): WorkloadLogEvent => {
        const { logStreamName } = event;
        const stream = streams.get(logStreamName);
        return {
          id: event.id,
          timestamp: event.timestamp,
          message: event.message,
          containerName: stream?.containerName ?? '',
          taskId: stream?.taskId ?? '',
          logGroupName,
          logStreamName,
        };
      });
    }),
  );
  const events = pages
    .flat()
    .sort((first, second) => first.timestamp.localeCompare(second.timestamp));
  return { events, nextToken: encodeTokens(nextTokens) };
}

/** The log events of one task's containers. */
export async function getTaskLogs(
  context: EcsContext,
  clusterName: string,
  taskId: string,
  query: WorkloadLogsQuery,
): Promise<WorkloadLogsPage> {
  const task = await getTask(context, clusterName, taskId);
  const setup = await describeTaskSetup(context, task.taskDefinition ?? undefined);
  return readEvents(context, setup, [taskId], query);
}

/**
 * The log events of a service's running and recently stopped tasks. Only those tasks: another
 * service of the same task definition writes to the same log group.
 */
export async function getServiceLogs(
  context: EcsContext,
  clusterName: string,
  serviceName: string,
  query: WorkloadLogsQuery,
): Promise<WorkloadLogsPage> {
  const service = await getService(context, clusterName, serviceName);
  const [setup, tasks] = await Promise.all([
    describeTaskSetup(context, service.taskDefinition ?? undefined),
    listTasks(context, clusterName, 'ANY', serviceName),
  ]);
  const newestFirst = [...tasks].sort((first, second) =>
    (second.createdAt ?? '').localeCompare(first.createdAt ?? ''),
  );
  return readEvents(
    context,
    setup,
    newestFirst.map((task) => task.taskId),
    query,
  );
}
