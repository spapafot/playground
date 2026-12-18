export type PartitionDateSource = 'EventTime' | 'DeliveryTime';

/** Where S3 delivers the access logs of a vector or table bucket. */
export interface ServerAccessLogging {
  targetBucket: string;
  targetPrefix: string;
  partitionDateSource: PartitionDateSource;
}

export const DATE_SOURCE_LABELS: Record<PartitionDateSource, string> = {
  EventTime: 'S3 event time',
  DeliveryTime: 'Log file delivery time',
};
