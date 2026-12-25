import { z } from 'zod';

export const serverAccessLoggingSchema = z.object({
  targetBucket: z.string().min(1),
  targetPrefix: z.string(),
  /** Which date S3 puts in the log object keys. */
  partitionDateSource: z.enum(['EventTime', 'DeliveryTime']),
});

export const serverAccessLoggingBodySchema = z.object({
  logging: serverAccessLoggingSchema.nullable(),
  /** The logging as the page last read it, null when it was off. */
  loaded: serverAccessLoggingSchema.nullable().optional(),
});

/** Where S3 delivers the access logs of a vector or table bucket. */
export type ServerAccessLogging = z.infer<typeof serverAccessLoggingSchema>;

/** The logging status of S3 Vectors and S3 Tables, which share one shape. */
interface SdkLoggingStatus {
  loggingEnabled?: {
    targetBucket: string | undefined;
    targetPrefix: string | undefined;
    targetObjectKeyFormat:
      { partitionedPrefix: { partitionDateSource: string | undefined } | undefined } | undefined;
  };
}

export function fromSdkLogging(status: SdkLoggingStatus | undefined): ServerAccessLogging | null {
  const enabled = status?.loggingEnabled;
  if (!enabled?.targetBucket) return null;
  const dateSource = enabled.targetObjectKeyFormat?.partitionedPrefix?.partitionDateSource;
  return {
    targetBucket: enabled.targetBucket,
    targetPrefix: enabled.targetPrefix ?? '',
    partitionDateSource: dateSource === 'DeliveryTime' ? 'DeliveryTime' : 'EventTime',
  };
}

/** An empty status turns logging off. */
export function toSdkLogging(logging: ServerAccessLogging | null) {
  if (!logging) return {};
  return {
    loggingEnabled: {
      targetBucket: logging.targetBucket,
      targetPrefix: logging.targetPrefix,
      targetObjectKeyFormat: {
        partitionedPrefix: { partitionDateSource: logging.partitionDateSource },
      },
    },
  };
}
