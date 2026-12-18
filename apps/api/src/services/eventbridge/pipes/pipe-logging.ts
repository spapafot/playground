import type {
  LogLevel,
  PipeLogConfiguration,
  PipeLogConfigurationParameters,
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

export type PipeLoggingInput = z.infer<typeof pipeLoggingSchema>;

export interface PipeLogging {
  level: LogLevel;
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

export async function prepareLogConfiguration(
  context: EventBridgeContext,
  logging: PipeLoggingInput | undefined,
): Promise<PipeLogConfigurationParameters> {
  if (!logging) return { Level: 'OFF' };
  await ensureLogGroup(context, logging.logGroupName);
  return {
    Level: logging.level,
    IncludeExecutionData: logging.includesExecutionData ? ['ALL'] : [],
    CloudwatchLogsLogDestination: { LogGroupArn: await logGroupArn(context, logging.logGroupName) },
  };
}
