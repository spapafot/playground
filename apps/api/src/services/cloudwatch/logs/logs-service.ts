import {
  type CloudWatchLogsClient,
  CreateLogGroupCommand,
  CreateLogStreamCommand,
  DeleteLogGroupCommand,
  DeleteLogStreamCommand,
  DeleteRetentionPolicyCommand,
  DescribeLogStreamsCommand,
  FilterLogEventsCommand,
  type FilteredLogEvent as SdkFilteredLogEvent,
  GetLogEventsCommand,
  ListTagsForResourceCommand,
  type LogGroup,
  type LogGroupClass,
  type LogStream,
  type OutputLogEvent,
  PutLogGroupDeletionProtectionCommand,
  PutRetentionPolicyCommand,
  TagResourceCommand,
  UntagResourceCommand,
  paginateDescribeLogGroups,
} from '@aws-sdk/client-cloudwatch-logs';

/** The console loads at most this many log groups ("By default, we only load up to 10,000"). */
export const MAX_LISTED_LOG_GROUPS = 10_000;
/** The largest page DescribeLogGroups and DescribeLogStreams accept. */
const DESCRIBE_PAGE_SIZE = 50;
/** DescribeLogGroups "arn" ends with this; tagging needs the ARN without it. */
const ARN_WILDCARD_SUFFIX = ':*';

export type CreatableLogGroupClass = Extract<
  LogGroupClass,
  'STANDARD' | 'INFREQUENT_ACCESS' | 'DELIVERY'
>;

export interface LogGroupSummary {
  name: string;
  /** As DescribeLogGroups "arn", ending in ":*" (the console shows this one). */
  arn: string;
  creationTime: string | null;
  /** null = Never expire. */
  retentionInDays: number | null;
  storedBytes: number | null;
  metricFilterCount: number;
  /** STANDARD | INFREQUENT_ACCESS | DELIVERY as the emulator returns it. */
  logGroupClass: string;
  kmsKeyId: string | null;
  deletionProtection: boolean;
}

export interface LogGroupDetail extends LogGroupSummary {
  tags: Record<string, string>;
}

export interface LogStreamSummary {
  name: string;
  arn: string;
  creationTime: string | null;
  firstEventTime: string | null;
  lastEventTime: string | null;
  lastIngestionTime: string | null;
}

export interface LogEvent {
  timestamp: string;
  ingestionTime: string | null;
  message: string;
}

export interface FilteredLogEvent extends LogEvent {
  /** eventId from FilterLogEvents. */
  id: string;
  logStreamName: string;
}

export interface CreateLogGroupInput {
  name: string;
  retentionInDays?: number | null;
  logGroupClass?: CreatableLogGroupClass;
  kmsKeyId?: string;
  deletionProtection?: boolean;
  tags?: Record<string, string>;
}

export interface LogStreamPage {
  logStreams: LogStreamSummary[];
  nextToken: string | null;
}

export interface ListLogStreamsOptions {
  nextToken?: string;
  prefix?: string;
}

export interface GetLogEventsOptions {
  startFromHead?: boolean;
  nextToken?: string;
  startTime?: number;
  endTime?: number;
  limit?: number;
}

export interface LogEventPage {
  events: LogEvent[];
  nextForwardToken: string | null;
  nextBackwardToken: string | null;
}

export interface FilterLogEventsOptions {
  filterPattern?: string;
  logStreamNames?: string[];
  startTime?: number;
  endTime?: number;
  nextToken?: string;
  limit?: number;
}

export interface FilteredLogEventPage {
  events: FilteredLogEvent[];
  nextToken: string | null;
}

export interface TagChanges {
  removedKeys: string[];
  /** Tags to add or overwrite; unchanged tags are left out. */
  changedTags: Record<string, string>;
}

/** An error the API error mapper turns into 404 Not Found. */
function notFoundError(message: string): Error {
  return Object.assign(new Error(message), {
    name: 'ResourceNotFoundException',
    $metadata: { httpStatusCode: 404 },
  });
}

export function toIsoTime(epochMilliseconds: number | undefined): string | null {
  return epochMilliseconds === undefined ? null : new Date(epochMilliseconds).toISOString();
}

function stripArnWildcard(arn: string): string {
  return arn.endsWith(ARN_WILDCARD_SUFFIX) ? arn.slice(0, -ARN_WILDCARD_SUFFIX.length) : arn;
}

/** The log group ARN without ":*", which TagResource and ListTagsForResource expect. */
export function taggableLogGroupArn(group: LogGroup): string {
  return group.logGroupArn ?? stripArnWildcard(group.arn ?? '');
}

export function toLogGroupSummary(group: LogGroup): LogGroupSummary {
  const arn = group.arn ?? (group.logGroupArn ? `${group.logGroupArn}${ARN_WILDCARD_SUFFIX}` : '');
  return {
    name: group.logGroupName ?? '',
    arn,
    creationTime: toIsoTime(group.creationTime),
    retentionInDays: group.retentionInDays ?? null,
    storedBytes: group.storedBytes ?? null,
    metricFilterCount: group.metricFilterCount ?? 0,
    logGroupClass: group.logGroupClass ?? 'STANDARD',
    kmsKeyId: group.kmsKeyId ?? null,
    deletionProtection: group.deletionProtectionEnabled ?? false,
  };
}

export function toLogStreamSummary(stream: LogStream): LogStreamSummary {
  return {
    name: stream.logStreamName ?? '',
    arn: stream.arn ?? '',
    creationTime: toIsoTime(stream.creationTime),
    firstEventTime: toIsoTime(stream.firstEventTimestamp),
    lastEventTime: toIsoTime(stream.lastEventTimestamp),
    lastIngestionTime: toIsoTime(stream.lastIngestionTime),
  };
}

export function toLogEvent(event: OutputLogEvent): LogEvent {
  return {
    timestamp: new Date(event.timestamp ?? 0).toISOString(),
    ingestionTime: toIsoTime(event.ingestionTime),
    message: event.message ?? '',
  };
}

export function toFilteredLogEvent(event: SdkFilteredLogEvent): FilteredLogEvent {
  return {
    ...toLogEvent(event),
    id: event.eventId ?? '',
    logStreamName: event.logStreamName ?? '',
  };
}

export function diffTags(
  current: Record<string, string>,
  desired: Record<string, string>,
): TagChanges {
  return {
    removedKeys: Object.keys(current).filter((key) => !(key in desired)),
    changedTags: Object.fromEntries(
      Object.entries(desired).filter(([key, value]) => current[key] !== value),
    ),
  };
}

function hasEntries(record: Record<string, string> | undefined): record is Record<string, string> {
  return record !== undefined && Object.keys(record).length > 0;
}

export function createLogsService(getClient: () => CloudWatchLogsClient) {
  async function listLogGroups(): Promise<LogGroupSummary[]> {
    const groups: LogGroupSummary[] = [];
    const pages = paginateDescribeLogGroups(
      { client: getClient(), pageSize: DESCRIBE_PAGE_SIZE },
      {},
    );
    for await (const page of pages) {
      groups.push(...(page.logGroups ?? []).map(toLogGroupSummary));
      if (groups.length >= MAX_LISTED_LOG_GROUPS) break;
    }
    return groups.slice(0, MAX_LISTED_LOG_GROUPS);
  }

  async function countLogGroups(): Promise<number> {
    return (await listLogGroups()).length;
  }

  /** DescribeLogGroups only searches by prefix, so longer names sharing it are skipped. */
  async function findLogGroup(name: string): Promise<LogGroup> {
    const pages = paginateDescribeLogGroups(
      { client: getClient(), pageSize: DESCRIBE_PAGE_SIZE },
      { logGroupNamePrefix: name },
    );
    for await (const page of pages) {
      const match = page.logGroups?.find((group) => group.logGroupName === name);
      if (match) return match;
    }
    throw notFoundError(`The log group ${name} does not exist.`);
  }

  async function getTags(resourceArn: string): Promise<Record<string, string>> {
    const response = await getClient().send(new ListTagsForResourceCommand({ resourceArn }));
    return response.tags ?? {};
  }

  async function getLogGroup(name: string): Promise<LogGroupDetail> {
    const group = await findLogGroup(name);
    const tags = await getTags(taggableLogGroupArn(group));
    return { ...toLogGroupSummary(group), tags };
  }

  async function setRetention(name: string, retentionInDays: number | null): Promise<void> {
    if (retentionInDays === null) {
      await getClient().send(new DeleteRetentionPolicyCommand({ logGroupName: name }));
      return;
    }
    await getClient().send(new PutRetentionPolicyCommand({ logGroupName: name, retentionInDays }));
  }

  async function createLogGroup(input: CreateLogGroupInput): Promise<void> {
    await getClient().send(
      new CreateLogGroupCommand({
        logGroupName: input.name,
        logGroupClass: input.logGroupClass,
        kmsKeyId: input.kmsKeyId || undefined,
        deletionProtectionEnabled: input.deletionProtection,
        tags: hasEntries(input.tags) ? input.tags : undefined,
      }),
    );
    // CreateLogGroup has no retention parameter; a new group never expires until this is set
    if (typeof input.retentionInDays === 'number') {
      await setRetention(input.name, input.retentionInDays);
    }
  }

  async function deleteLogGroup(name: string): Promise<void> {
    await getClient().send(new DeleteLogGroupCommand({ logGroupName: name }));
  }

  async function setDeletionProtection(name: string, enabled: boolean): Promise<void> {
    await getClient().send(
      new PutLogGroupDeletionProtectionCommand({
        logGroupIdentifier: name,
        deletionProtectionEnabled: enabled,
      }),
    );
  }

  /** Replaces the log group's tags with the given set. */
  async function setTags(name: string, tags: Record<string, string>): Promise<void> {
    const resourceArn = taggableLogGroupArn(await findLogGroup(name));
    const { removedKeys, changedTags } = diffTags(await getTags(resourceArn), tags);

    if (removedKeys.length > 0) {
      await getClient().send(new UntagResourceCommand({ resourceArn, tagKeys: removedKeys }));
    }
    if (hasEntries(changedTags)) {
      await getClient().send(new TagResourceCommand({ resourceArn, tags: changedTags }));
    }
  }

  async function listLogStreams(
    groupName: string,
    options: ListLogStreamsOptions = {},
  ): Promise<LogStreamPage> {
    // The emulator, like AWS, refuses to order by LastEventTime when a prefix is given
    const order = options.prefix
      ? { logStreamNamePrefix: options.prefix, orderBy: 'LogStreamName' as const }
      : { orderBy: 'LastEventTime' as const, descending: true };
    const response = await getClient().send(
      new DescribeLogStreamsCommand({
        logGroupName: groupName,
        limit: DESCRIBE_PAGE_SIZE,
        nextToken: options.nextToken,
        ...order,
      }),
    );
    return {
      logStreams: (response.logStreams ?? []).map(toLogStreamSummary),
      nextToken: response.nextToken ?? null,
    };
  }

  async function createLogStream(groupName: string, streamName: string): Promise<void> {
    await getClient().send(
      new CreateLogStreamCommand({ logGroupName: groupName, logStreamName: streamName }),
    );
  }

  async function deleteLogStream(groupName: string, streamName: string): Promise<void> {
    await getClient().send(
      new DeleteLogStreamCommand({ logGroupName: groupName, logStreamName: streamName }),
    );
  }

  async function getLogEvents(
    groupName: string,
    streamName: string,
    options: GetLogEventsOptions = {},
  ): Promise<LogEventPage> {
    const response = await getClient().send(
      new GetLogEventsCommand({
        logGroupName: groupName,
        logStreamName: streamName,
        startFromHead: options.startFromHead,
        nextToken: options.nextToken,
        startTime: options.startTime,
        endTime: options.endTime,
        limit: options.limit,
      }),
    );
    return {
      events: (response.events ?? []).map(toLogEvent),
      nextForwardToken: response.nextForwardToken ?? null,
      nextBackwardToken: response.nextBackwardToken ?? null,
    };
  }

  async function filterLogEvents(
    groupName: string,
    options: FilterLogEventsOptions = {},
  ): Promise<FilteredLogEventPage> {
    const hasStreamNames =
      options.logStreamNames !== undefined && options.logStreamNames.length > 0;
    const response = await getClient().send(
      new FilterLogEventsCommand({
        logGroupName: groupName,
        filterPattern: options.filterPattern || undefined,
        logStreamNames: hasStreamNames ? options.logStreamNames : undefined,
        startTime: options.startTime,
        endTime: options.endTime,
        nextToken: options.nextToken,
        limit: options.limit,
      }),
    );
    return {
      events: (response.events ?? []).map(toFilteredLogEvent),
      nextToken: response.nextToken ?? null,
    };
  }

  return {
    listLogGroups,
    countLogGroups,
    getLogGroup,
    createLogGroup,
    deleteLogGroup,
    setRetention,
    setDeletionProtection,
    setTags,
    listLogStreams,
    createLogStream,
    deleteLogStream,
    getLogEvents,
    filterLogEvents,
  };
}

export type LogsService = ReturnType<typeof createLogsService>;
