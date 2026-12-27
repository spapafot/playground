import {
  CreateEventCommand,
  DeleteEventCommand,
  type Event,
  ListActorsCommand,
  ListEventsCommand,
  ListSessionsCommand,
  type PayloadType,
  type Role,
} from '@aws-sdk/client-bedrock-agentcore';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, toIsoString } from '../identity-memory/identity-memory-format.js';
import { toJsonText } from '../../shared/exact-json.js';

export const EVENT_ROLES = ['USER', 'ASSISTANT', 'TOOL', 'OTHER'] as const satisfies Role[];

/** An actor is who an agent talks to; its events are kept per session. */
export interface MemoryActorDto {
  id: string;
}

export interface MemorySessionDto {
  id: string;
  createdAt: string | null;
}

export interface EventPartDto {
  /** Null for data that an agent stored as JSON, whose text it then is. */
  role: string | null;
  text: string;
}

export interface MemoryEventDto {
  id: string;
  actorId: string;
  sessionId: string;
  createdAt: string | null;
  parts: EventPartDto[];
}

export interface CreateMemoryEventInput {
  actorId: string;
  /** Left out: the service starts a session. */
  sessionId?: string;
  role: (typeof EVENT_ROLES)[number];
  text: string;
}

function toEventPart(payload: PayloadType): EventPartDto {
  if (payload.conversational) {
    const { role, content } = payload.conversational;
    return { role: role ?? null, text: content?.text ?? '' };
  }
  return { role: null, text: toJsonText(payload.blob ?? payload) };
}

function toMemoryEventDto(event: Event | undefined): MemoryEventDto {
  return {
    id: event?.eventId ?? '',
    actorId: event?.actorId ?? '',
    sessionId: event?.sessionId ?? '',
    createdAt: toIsoString(event?.eventTimestamp),
    parts: listOf(event?.payload).map(toEventPart),
  };
}

export async function listMemoryActors(
  context: AgentCoreContext,
  memoryId: string,
): Promise<MemoryActorDto[]> {
  const actors: MemoryActorDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.data().send(new ListActorsCommand({ memoryId, nextToken }));
    actors.push(...listOf(response.actorSummaries).map(({ actorId }) => ({ id: actorId ?? '' })));
    nextToken = response.nextToken;
  } while (nextToken);
  return actors;
}

/** A session stays in the list when all its events are deleted. */
export async function listMemorySessions(
  context: AgentCoreContext,
  memoryId: string,
  actorId: string,
): Promise<MemorySessionDto[]> {
  const sessions: MemorySessionDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .data()
      .send(new ListSessionsCommand({ memoryId, actorId, nextToken }));
    sessions.push(
      ...listOf(response.sessionSummaries).map(({ sessionId, createdAt }) => ({
        id: sessionId ?? '',
        createdAt: toIsoString(createdAt),
      })),
    );
    nextToken = response.nextToken;
  } while (nextToken);
  return sessions;
}

export async function listMemoryEvents(
  context: AgentCoreContext,
  memoryId: string,
  { actorId, sessionId }: { actorId: string; sessionId: string },
): Promise<MemoryEventDto[]> {
  const events: MemoryEventDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .data()
      .send(
        new ListEventsCommand({ memoryId, actorId, sessionId, includePayloads: true, nextToken }),
      );
    events.push(...listOf(response.events).map(toMemoryEventDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return events;
}

export async function createMemoryEvent(
  context: AgentCoreContext,
  memoryId: string,
  { actorId, sessionId, role, text }: CreateMemoryEventInput,
): Promise<MemoryEventDto> {
  const response = await context.data().send(
    new CreateEventCommand({
      memoryId,
      actorId,
      sessionId,
      eventTimestamp: new Date(),
      payload: [{ conversational: { role, content: { text } } }],
    }),
  );
  return toMemoryEventDto(response.event);
}

export async function deleteMemoryEvent(
  context: AgentCoreContext,
  memoryId: string,
  eventId: string,
  { actorId, sessionId }: { actorId: string; sessionId: string },
): Promise<void> {
  await context.data().send(new DeleteEventCommand({ memoryId, eventId, actorId, sessionId }));
}
