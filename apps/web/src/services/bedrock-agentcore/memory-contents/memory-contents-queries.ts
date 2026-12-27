import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { useAgentCoreMutation } from '../agentcore-queries';
import { identityMemoryKeys } from '../identity-memory/identity-memory-queries';
import {
  createEvent,
  createRecord,
  deleteEvent,
  deleteRecord,
  getRecord,
  listActors,
  listEvents,
  listRecords,
  listSessions,
  updateRecord,
} from './memory-contents-api';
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

export const memoryContentsKeys = {
  /** The actors, their sessions and the events of these. */
  events: (memoryId: string) => [...identityMemoryKeys.memoryContents(memoryId), 'events'] as const,
  records: (memoryId: string) =>
    [...identityMemoryKeys.memoryContents(memoryId), 'records'] as const,
  record: (memoryId: string, recordId: string) =>
    [...identityMemoryKeys.memoryContents(memoryId), 'record', recordId] as const,
};

export function useMemoryActors(memoryId: string): UseQueryResult<MemoryActor[], ApiError> {
  return useQuery<MemoryActor[], ApiError>({
    queryKey: [...memoryContentsKeys.events(memoryId), 'actors'],
    queryFn: () => listActors(memoryId),
  });
}

export function useMemorySessions(
  memoryId: string,
  actorId: string | undefined,
): UseQueryResult<MemorySession[], ApiError> {
  return useQuery<MemorySession[], ApiError>({
    queryKey: [...memoryContentsKeys.events(memoryId), 'sessions', actorId],
    queryFn: () => listSessions(memoryId, actorId ?? ''),
    enabled: actorId !== undefined,
  });
}

export function useMemoryEvents(
  memoryId: string,
  session: ActorSession | undefined,
): UseQueryResult<MemoryEvent[], ApiError> {
  return useQuery<MemoryEvent[], ApiError>({
    queryKey: [...memoryContentsKeys.events(memoryId), 'list', session],
    queryFn: () => listEvents(memoryId, session ?? { actorId: '', sessionId: '' }),
    enabled: session !== undefined,
  });
}

/** Also refreshes the records: the strategies of the memory make records from events. */
export function useCreateEvent(memoryId: string) {
  return useAgentCoreMutation<MemoryEvent, CreateEventInput>(
    (input) => createEvent(memoryId, input),
    () => [memoryContentsKeys.events(memoryId), memoryContentsKeys.records(memoryId)],
  );
}

export function useDeleteEvent(memoryId: string) {
  return useAgentCoreMutation<void, MemoryEvent>(
    (event) => deleteEvent(memoryId, event),
    () => [memoryContentsKeys.events(memoryId)],
  );
}

export function useMemoryRecords(
  memoryId: string,
  search: RecordSearch,
): UseQueryResult<MemoryRecord[], ApiError> {
  return useQuery<MemoryRecord[], ApiError>({
    queryKey: [...memoryContentsKeys.records(memoryId), search],
    queryFn: () => listRecords(memoryId, search),
  });
}

export function useMemoryRecord(
  memoryId: string,
  recordId: string,
): UseQueryResult<MemoryRecord, ApiError> {
  return useQuery<MemoryRecord, ApiError>({
    queryKey: memoryContentsKeys.record(memoryId, recordId),
    queryFn: () => getRecord(memoryId, recordId),
  });
}

export function useCreateRecord(memoryId: string) {
  return useAgentCoreMutation<MemoryRecord, CreateRecordInput>(
    (input) => createRecord(memoryId, input),
    () => [memoryContentsKeys.records(memoryId)],
  );
}

export function useUpdateRecord(memoryId: string, recordId: string) {
  return useAgentCoreMutation<MemoryRecord, UpdateRecordInput>(
    (input) => updateRecord(memoryId, recordId, input),
    () => [memoryContentsKeys.records(memoryId), memoryContentsKeys.record(memoryId, recordId)],
  );
}

export function useDeleteRecord(memoryId: string) {
  return useAgentCoreMutation<void, string>(
    (recordId) => deleteRecord(memoryId, recordId),
    () => [memoryContentsKeys.records(memoryId)],
  );
}
