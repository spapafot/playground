/** STANDARD, INFREQUENT_ACCESS or DELIVERY as the emulator returns it. */
export type LogGroupClass = 'STANDARD' | 'INFREQUENT_ACCESS' | 'DELIVERY';

export interface LogGroupSummary {
  name: string;
  /** Ends in ":*", as the console shows it. */
  arn: string;
  creationTime: string | null;
  /** Null means "Never expire". */
  retentionInDays: number | null;
  storedBytes: number | null;
  metricFilterCount: number;
  logGroupClass: string;
  kmsKeyId: string | null;
  deletionProtection: boolean;
}

export interface LogGroupDetail extends LogGroupSummary {
  tags: Record<string, string>;
}

export interface CreateLogGroupInput {
  name: string;
  retentionInDays?: number | null;
  logGroupClass?: LogGroupClass;
  kmsKeyId?: string;
  deletionProtection?: boolean;
  tags?: Record<string, string>;
}

export interface LogStreamSummary {
  name: string;
  arn: string;
  creationTime: string | null;
  firstEventTime: string | null;
  /** Null for a stream that has no events yet. */
  lastEventTime: string | null;
  lastIngestionTime: string | null;
}

export interface LogStreamPage {
  logStreams: LogStreamSummary[];
  nextToken: string | null;
}

export interface LogEvent {
  timestamp: string;
  ingestionTime: string | null;
  message: string;
}

export interface LogEventsPage {
  events: LogEvent[];
  nextForwardToken: string | null;
  nextBackwardToken: string | null;
}

export interface FilteredLogEvent extends LogEvent {
  id: string;
  logStreamName: string;
}

export interface FilteredLogEventsPage {
  events: FilteredLogEvent[];
  nextToken: string | null;
}

/** Epoch milliseconds; an open end means "until now". */
export interface TimeRange {
  startTime?: number;
  endTime?: number;
}

export interface GetLogEventsOptions extends TimeRange {
  nextToken?: string;
  startFromHead?: boolean;
  limit?: number;
}

export interface FilterLogEventsOptions extends TimeRange {
  filterPattern?: string;
  logStreamNames?: string[];
  nextToken?: string;
  limit?: number;
}

export interface CreatedLogResource {
  name: string;
}
