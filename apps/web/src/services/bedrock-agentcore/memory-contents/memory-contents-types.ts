export type EventRole = 'USER' | 'ASSISTANT' | 'TOOL' | 'OTHER';

export interface MemoryActor {
  id: string;
}

export interface MemorySession {
  id: string;
  createdAt: string | null;
}

/** A session belongs to one actor. */
export interface ActorSession {
  actorId: string;
  sessionId: string;
}

export interface MemoryEvent extends ActorSession {
  id: string;
  createdAt: string | null;
  /** `role` is null for data that an agent stored, whose JSON `text` is. */
  parts: { role: string | null; text: string }[];
}

export interface CreateEventInput {
  actorId: string;
  sessionId?: string;
  role: EventRole;
  text: string;
}

export interface MemoryRecord {
  id: string;
  text: string;
  namespaces: string[];
  strategyId: string | null;
  /** Null unless the records were searched. */
  score: number | null;
  createdAt: string | null;
}

export interface RecordSearch {
  namespacePath: string;
  query: string;
}

export interface CreateRecordInput {
  text: string;
  namespace: string;
  strategyId?: string;
}

export interface UpdateRecordInput {
  text: string;
  loaded: { text: string };
}
