import {
  DescribeLogStreamsCommand,
  GetLogEventsCommand,
  type OutputLogEvent,
} from '@aws-sdk/client-cloudwatch-logs';
import { arnName, toIso } from '../ecs-common.js';
import { getClusterArn } from '../clusters/clusters-service.js';
import type { EcsContext } from '../ecs-context.js';
import { eventLogGroupName } from './event-capture-service.js';

/** What the page shows at most: the newest events of the time range. */
export const MAX_CLUSTER_EVENTS = 1000;
const MAX_STREAMS = 10;
const DETAIL_TYPE_PREFIX = 'ECS ';
const RESOURCE_ARN_PATTERN = /:(task|service|container-instance)\//;

export interface ClusterEvent {
  id: string;
  time: string | null;
  /** "Task State Change", "Service Action", "Deployment State Change" ... */
  eventType: string;
  resourceType: 'task' | 'service' | 'container-instance' | null;
  /** A task ID or a service name. */
  resourceName: string;
  /** A task's last status, or what happened to the service, such as SERVICE_STEADY_STATE. */
  status: string | null;
  reason: string | null;
}

export interface ClusterEventList {
  events: ClusterEvent[];
  /** Older events of the time range were left out. */
  isTruncated: boolean;
}

/** The part of an EventBridge event of Amazon ECS that the event history shows. */
interface EcsEvent {
  id?: string;
  'detail-type'?: string;
  time?: string;
  resources?: string[];
  detail?: {
    lastStatus?: string;
    status?: string;
    eventName?: string;
    stoppedReason?: string;
    reason?: string;
  };
}

function toResourceType(arn: string): ClusterEvent['resourceType'] {
  return (RESOURCE_ARN_PATTERN.exec(arn)?.[1] as ClusterEvent['resourceType']) ?? null;
}

/** Null for a line that is no event, which another program can have written to the group. */
export function toClusterEvent(logEvent: OutputLogEvent): ClusterEvent | null {
  let event: EcsEvent;
  try {
    event = JSON.parse(logEvent.message ?? '') as EcsEvent;
  } catch {
    return null;
  }
  const detailType = event['detail-type'];
  if (!event.id || !detailType) return null;
  const { detail = {}, resources: [arn = ''] = [] } = event;
  return {
    id: event.id,
    time: event.time ?? toIso(new Date(logEvent.timestamp ?? 0)),
    eventType: detailType.replace(DETAIL_TYPE_PREFIX, ''),
    resourceType: toResourceType(arn),
    resourceName: arnName(arn),
    status: detail.eventName ?? detail.lastStatus ?? detail.status ?? null,
    reason: detail.stoppedReason ?? detail.reason ?? null,
  };
}

async function listStreamNames(context: EcsContext, logGroupName: string): Promise<string[]> {
  try {
    const { logStreams = [] } = await context.logs().send(
      new DescribeLogStreamsCommand({
        logGroupName,
        orderBy: 'LastEventTime',
        descending: true,
        limit: MAX_STREAMS,
      }),
    );
    return logStreams.map(({ logStreamName = '' }) => logStreamName);
  } catch (error) {
    // The group is made when event capture is turned on, and can be deleted in CloudWatch
    if (error instanceof Error && error.name === 'ResourceNotFoundException') return [];
    throw error;
  }
}

/** The newest events first. EventBridge writes the events of one rule to one stream. */
export async function listClusterEvents(
  context: EcsContext,
  clusterName: string,
  startTime?: number,
): Promise<ClusterEventList> {
  await getClusterArn(context, clusterName);
  const logGroupName = eventLogGroupName(clusterName);
  const streams = await Promise.all(
    (await listStreamNames(context, logGroupName)).map(async (logStreamName) => {
      const { events = [] } = await context.logs().send(
        new GetLogEventsCommand({
          logGroupName,
          logStreamName,
          startTime,
          startFromHead: false,
          limit: MAX_CLUSTER_EVENTS,
        }),
      );
      return events.reverse();
    }),
  );
  const newestFirst = streams
    .flat()
    .sort((first, second) => (second.timestamp ?? 0) - (first.timestamp ?? 0));
  return {
    events: newestFirst
      .slice(0, MAX_CLUSTER_EVENTS)
      .flatMap((logEvent) => toClusterEvent(logEvent) ?? []),
    isTruncated: newestFirst.length >= MAX_CLUSTER_EVENTS,
  };
}
