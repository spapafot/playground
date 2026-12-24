import type {
  CloudwatchLogsLogDestinationParameters,
  FirehoseLogDestinationParameters,
  LogLevel,
  PipeLogConfiguration,
  PipeLogConfigurationParameters,
  S3LogDestinationParameters,
} from '@aws-sdk/client-pipes';
import { z } from 'zod';
import type { EventBridgeContext } from '../eventbridge-context.js';
import { ensureLogGroup, logGroupArn, logGroupNameFromArn } from '../targets/log-group.js';

export const pipeLoggingSchema = z.object({
  level: z.enum(['ERROR', 'INFO', 'TRACE']),
  includesExecutionData: z.boolean(),
  logGroupName: z
    .string()
    .regex(/^[\w./#-]{1,512}$/, 'Log group names use letters, numbers and . _ - / #'),
});

/** Without a log group, the records keep going where they go now. */
export const pipeLoggingChangeSchema = pipeLoggingSchema.partial({ logGroupName: true });

export type PipeLoggingInput = z.infer<typeof pipeLoggingChangeSchema>;

export interface PipeLogging {
  level: Exclude<LogLevel, 'OFF'>;
  includesExecutionData: boolean;
  /** Null for a pipe that logs to another kind of destination only. */
  logGroupName: string | null;
}

export function toPipeLogging(configuration: PipeLogConfiguration | undefined): PipeLogging | null {
  if (!configuration?.Level || configuration.Level === 'OFF') return null;
  return {
    level: configuration.Level,
    includesExecutionData: configuration.IncludeExecutionData?.includes('ALL') ?? false,
    logGroupName: logGroupNameFromArn(configuration.CloudwatchLogsLogDestination?.LogGroupArn),
  };
}

async function logGroupDestination(
  context: EventBridgeContext,
  logGroupName: string,
): Promise<PipeLogConfigurationParameters['CloudwatchLogsLogDestination']> {
  await ensureLogGroup(context, logGroupName);
  return { LogGroupArn: await logGroupArn(context, logGroupName) };
}

/**
 * EventBridge replaces the configuration as a whole. `current` is the one that the pipe has: its
 * bucket and its delivery stream, which Playground has no fields for, go along.
 */
export async function prepareLogConfiguration(
  context: EventBridgeContext,
  logging: PipeLoggingInput | undefined,
  current: PipeLogConfiguration = {},
): Promise<PipeLogConfigurationParameters> {
  const { S3LogDestination, FirehoseLogDestination, CloudwatchLogsLogDestination } = current;
  const otherDestinations = {
    // The SDK reads each member as optional and takes the same ones back
    ...(S3LogDestination && {
      S3LogDestination: S3LogDestination as S3LogDestinationParameters,
    }),
    ...(FirehoseLogDestination && {
      FirehoseLogDestination: FirehoseLogDestination as FirehoseLogDestinationParameters,
    }),
  };
  if (!logging) return { ...otherDestinations, Level: 'OFF' };
  const { logGroupName } = logging;
  const isSameGroup =
    logGroupName === undefined ||
    logGroupName === logGroupNameFromArn(CloudwatchLogsLogDestination?.LogGroupArn);
  return {
    ...otherDestinations,
    Level: logging.level,
    IncludeExecutionData: logging.includesExecutionData ? ['ALL'] : [],
    CloudwatchLogsLogDestination: isSameGroup
      ? (CloudwatchLogsLogDestination as CloudwatchLogsLogDestinationParameters | undefined)
      : await logGroupDestination(context, logGroupName),
  };
}
