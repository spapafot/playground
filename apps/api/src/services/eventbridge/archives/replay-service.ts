import {
  CancelReplayCommand,
  DescribeReplayCommand,
  ListReplaysCommand,
  type Replay,
  StartReplayCommand,
} from '@aws-sdk/client-eventbridge';
import { emptyToNull, PAGE_SIZE } from '../eventbridge-common.js';
import type { EventBridgeContext } from '../eventbridge-context.js';
import { eventBusArn, eventBusNameFromArn, getArchive } from './archive-service.js';

const ARCHIVE_RESOURCE = ':archive/';

export interface ReplaySummary {
  name: string;
  archiveName: string;
  /** For example STARTING, RUNNING, COMPLETED, CANCELLING, CANCELLED or FAILED. */
  state: string;
  /** The window of event times that is replayed. */
  eventsFrom: string | null;
  eventsUntil: string | null;
  lastReplayedAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
}

export interface ReplayDetail extends ReplaySummary {
  arn: string;
  stateReason: string | null;
  description: string | null;
  eventBusName: string;
  /** Empty when every rule of the bus receives the events. */
  ruleArns: string[];
}

export interface StartReplayInput {
  name: string;
  archiveName: string;
  description?: string;
  eventsFrom: string;
  eventsUntil: string;
  /** Left out for every rule of the bus. */
  ruleArns?: string[];
}

function toIsoString(date: Date | undefined): string | null {
  return date?.toISOString() ?? null;
}

export function toReplaySummary(replay: Replay): ReplaySummary {
  return {
    name: replay.ReplayName ?? '',
    archiveName: replay.EventSourceArn?.split(ARCHIVE_RESOURCE)[1] ?? '',
    state: replay.State ?? '',
    eventsFrom: toIsoString(replay.EventStartTime),
    eventsUntil: toIsoString(replay.EventEndTime),
    lastReplayedAt: toIsoString(replay.EventLastReplayedTime),
    startedAt: toIsoString(replay.ReplayStartTime),
    endedAt: toIsoString(replay.ReplayEndTime),
  };
}

export async function listReplays(context: EventBridgeContext): Promise<ReplaySummary[]> {
  const replays: ReplaySummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .eventbridge()
      .send(new ListReplaysCommand({ Limit: PAGE_SIZE, NextToken: nextToken }));
    replays.push(...(page.Replays ?? []).map(toReplaySummary));
    nextToken = page.NextToken;
  } while (nextToken);
  return replays;
}

export async function getReplay(context: EventBridgeContext, name: string): Promise<ReplayDetail> {
  const replay = await context.eventbridge().send(new DescribeReplayCommand({ ReplayName: name }));
  return {
    ...toReplaySummary(replay),
    arn: replay.ReplayArn ?? '',
    stateReason: emptyToNull(replay.StateReason),
    description: emptyToNull(replay.Description),
    eventBusName: eventBusNameFromArn(replay.Destination?.Arn),
    ruleArns: replay.Destination?.FilterArns ?? [],
  };
}

/** The events always go back to the bus they came from: EventBridge allows no other one. */
export async function startReplay(
  context: EventBridgeContext,
  input: StartReplayInput,
): Promise<string> {
  const archive = await getArchive(context, input.archiveName);
  const response = await context.eventbridge().send(
    new StartReplayCommand({
      ReplayName: input.name,
      Description: input.description,
      EventSourceArn: archive.arn,
      EventStartTime: new Date(input.eventsFrom),
      EventEndTime: new Date(input.eventsUntil),
      Destination: {
        Arn: eventBusArn(context, await context.getAccountId(), archive.eventBusName),
        FilterArns: input.ruleArns,
      },
    }),
  );
  return response.ReplayArn ?? '';
}

export async function cancelReplay(context: EventBridgeContext, name: string): Promise<void> {
  await context.eventbridge().send(new CancelReplayCommand({ ReplayName: name }));
}
