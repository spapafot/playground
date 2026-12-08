export interface StartQueryInput {
  queryString: string;
  /** Empty when the query names its log groups in a SOURCE command. */
  logGroupNames: string[];
  /** Epoch milliseconds. */
  startTime: number;
  /** Epoch milliseconds. */
  endTime: number;
}

export interface QueryStatistics {
  recordsMatched: number;
  recordsScanned: number;
  bytesScanned: number;
}

/** Scheduled, Running, Complete, Failed, Cancelled, Timeout or Unknown. */
export type QueryStatus = string;

export interface QueryResult {
  id: string;
  status: QueryStatus;
  /** Every field of the records, in the order they first appear. */
  fields: string[];
  records: Record<string, string>[];
  statistics: QueryStatistics | null;
}

export interface QuerySummary {
  id: string;
  /** As DescribeQueries answers it; the emulator puts a SOURCE clause in front. */
  queryString: string;
  status: QueryStatus;
  createTime: string | null;
  logGroupName: string | null;
}
