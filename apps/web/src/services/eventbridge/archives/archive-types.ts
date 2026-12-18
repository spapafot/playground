export interface ArchiveSummary {
  name: string;
  eventBusName: string;
  /** For example ENABLED, DISABLED, CREATING or CREATE_FAILED. */
  state: string;
  /** Null keeps the events forever. */
  retentionDays: number | null;
  eventCount: number;
  sizeInBytes: number;
  createdAt: string | null;
}

export interface ArchiveDetail extends ArchiveSummary {
  arn: string;
  stateReason: string | null;
  description: string | null;
  /** Null when the archive keeps every event of the bus. */
  eventPattern: string | null;
  kmsKeyIdentifier: string | null;
}

/** The body of PUT /archives/:name. What is left out is cleared. */
export interface ArchiveSettingsInput {
  description?: string;
  eventPattern?: string;
  retentionDays?: number;
  kmsKeyIdentifier?: string;
}

export interface CreateArchiveInput extends ArchiveSettingsInput {
  name: string;
  eventBusName: string;
}

export interface ReplaySummary {
  name: string;
  archiveName: string;
  /** STARTING, RUNNING, COMPLETED, CANCELLING, CANCELLED or FAILED. */
  state: string;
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
  ruleArns?: string[];
}
