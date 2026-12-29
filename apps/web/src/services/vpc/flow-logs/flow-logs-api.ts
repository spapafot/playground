import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';

export type FlowLogTrafficType = 'ACCEPT' | 'REJECT' | 'ALL';
/** Of the log files in S3. */
export type FlowLogFileFormat = 'plain-text' | 'parquet';
/** Seconds. */
export type FlowLogInterval = 60 | 600;

/** Mirrors FlowLogSummary of /api/vpc/flow-logs. */
export interface FlowLogSummary {
  flowLogId: string;
  name: string | null;
  resourceId: string | null;
  trafficType: string | null;
  /** cloud-watch-logs, s3 or kinesis-data-firehose. */
  destinationType: string | null;
  /** The log group's name, or the ARN of the bucket or stream. */
  destination: string | null;
  roleArn: string | null;
  maxAggregationInterval: number | null;
  logFormat: string | null;
  /** plain-text or parquet, for flow logs in S3. */
  fileFormat: string | null;
  status: string | null;
  deliveryStatus: string | null;
  deliveryError: string | null;
  createdAt: string | null;
  tags: Ec2Tag[];
}

export type FlowLogDestination =
  | {
      type: 'cloud-watch-logs';
      logGroupName: string;
      role: { roleArn: string } | { newRoleName: string };
    }
  | {
      type: 's3';
      bucketArn: string;
      fileFormat: FlowLogFileFormat;
      hiveCompatiblePartitions: boolean;
      perHourPartition: boolean;
    };

export interface CreateFlowLogInput {
  name?: string;
  resourceIds: string[];
  /** Left out for transit gateways. */
  trafficType?: FlowLogTrafficType;
  maxAggregationInterval: FlowLogInterval;
  destination: FlowLogDestination;
  /** The default format when left out. */
  logFormat?: string;
  tags: Ec2Tag[];
}

const FLOW_LOGS_API_PATH = '/vpc/flow-logs';

export const flowLogsApi = {
  list: async (resourceId: string): Promise<FlowLogSummary[]> =>
    (
      await request<{ flowLogs: FlowLogSummary[] }>(
        `${FLOW_LOGS_API_PATH}?resourceId=${encodeURIComponent(resourceId)}`,
      )
    ).flowLogs,

  create: async (input: CreateFlowLogInput): Promise<string[]> =>
    (await request<{ flowLogIds: string[] }>(FLOW_LOGS_API_PATH, { method: 'POST', body: input }))
      .flowLogIds,

  delete: (flowLogId: string): Promise<void> =>
    request<void>(`${FLOW_LOGS_API_PATH}/${encodeURIComponent(flowLogId)}`, { method: 'DELETE' }),
};
