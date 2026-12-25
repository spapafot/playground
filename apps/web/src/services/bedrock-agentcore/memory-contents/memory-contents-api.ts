import { request } from '../../../api/client';
import { memoryApiPath } from '../identity-memory/identity-memory-api';
import type {
  ActorSession,
  CreateEventInput,
  CreateRecordInput,
  MemoryActor,
  MemoryEvent,
  MemoryRecord,
  MemorySession,
  RecordSearch,
  UpdateRecordInput,
} from './memory-contents-types';

function sessionQuery({ actorId, sessionId }: ActorSession): string {
  return new URLSearchParams({ actorId, sessionId }).toString();
}

function eventsPath(memoryId: string): string {
  return `${memoryApiPath(memoryId)}/events`;
}

function recordsPath(memoryId: string): string {
  return `${memoryApiPath(memoryId)}/records`;
}

function recordPath(memoryId: string, recordId: string): string {
  return `${recordsPath(memoryId)}/${encodeURIComponent(recordId)}`;
}

export async function listActors(memoryId: string): Promise<MemoryActor[]> {
  return (await request<{ actors: MemoryActor[] }>(`${memoryApiPath(memoryId)}/actors`)).actors;
}

export async function listSessions(memoryId: string, actorId: string): Promise<MemorySession[]> {
  const query = new URLSearchParams({ actorId }).toString();
  const path = `${memoryApiPath(memoryId)}/sessions?${query}`;
  return (await request<{ sessions: MemorySession[] }>(path)).sessions;
}

export async function listEvents(memoryId: string, session: ActorSession): Promise<MemoryEvent[]> {
  const path = `${eventsPath(memoryId)}?${sessionQuery(session)}`;
  return (await request<{ events: MemoryEvent[] }>(path)).events;
}

export async function createEvent(memoryId: string, input: CreateEventInput): Promise<MemoryEvent> {
  const options = { method: 'POST', body: input } as const;
  return (await request<{ event: MemoryEvent }>(eventsPath(memoryId), options)).event;
}

export async function deleteEvent(memoryId: string, event: MemoryEvent): Promise<void> {
  const path = `${eventsPath(memoryId)}/${encodeURIComponent(event.id)}?${sessionQuery(event)}`;
  await request<void>(path, { method: 'DELETE' });
}

/** The records under the namespace path, or with a query the ones that match it best. */
export async function listRecords(
  memoryId: string,
  { namespacePath, query }: RecordSearch,
): Promise<MemoryRecord[]> {
  const search = new URLSearchParams({ namespacePath, ...(query ? { query } : {}) }).toString();
  const path = `${recordsPath(memoryId)}?${search}`;
  return (await request<{ records: MemoryRecord[] }>(path)).records;
}

export async function getRecord(memoryId: string, recordId: string): Promise<MemoryRecord> {
  return (await request<{ record: MemoryRecord }>(recordPath(memoryId, recordId))).record;
}

export async function createRecord(
  memoryId: string,
  input: CreateRecordInput,
): Promise<MemoryRecord> {
  const options = { method: 'POST', body: input } as const;
  return (await request<{ record: MemoryRecord }>(recordsPath(memoryId), options)).record;
}

export async function updateRecord(
  memoryId: string,
  recordId: string,
  input: UpdateRecordInput,
): Promise<MemoryRecord> {
  const options = { method: 'PATCH', body: input } as const;
  return (await request<{ record: MemoryRecord }>(recordPath(memoryId, recordId), options)).record;
}

export async function deleteRecord(memoryId: string, recordId: string): Promise<void> {
  await request<void>(recordPath(memoryId, recordId), { method: 'DELETE' });
}
