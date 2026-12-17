import { CreateLogGroupCommand } from '@aws-sdk/client-cloudwatch-logs';
import type {
  LogLevel,
  PipeLogConfiguration,
  PipeLogConfigurationParameters,
} from '@aws-sdk/client-pipes';
import { z } from 'zod';
import type { EventBridgeContext } from '../eventbridge-context.js';

const LOG_GROUP_EXISTS = 'ResourceAlreadyExistsException';
const LOG_GROUP_ARN_PART = ':log-group:';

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
  const logGroupArn = configuration.CloudwatchLogsLogDestination?.LogGroupArn;
  return {
    level: configuration.Level,
    includesExecutionData: configuration.IncludeExecutionData?.includes('ALL') ?? false,
    logGroupName: logGroupArn?.split(LOG_GROUP_ARN_PART)[1]?.replace(/:\*$/, '') ?? null,
  };
}

/** A pipe writes only to a group that exists, so the group is created when it is missing. */
async function ensureLogGroup(context: EventBridgeContext, logGroupName: string): Promise<void> {
  try {
    await context.logs().send(new CreateLogGroupCommand({ logGroupName }));
  } catch (error) {
    if (!(error instanceof Error && error.name === LOG_GROUP_EXISTS)) throw error;
  }
}

export async function prepareLogConfiguration(
  context: EventBridgeContext,
  logging: PipeLoggingInput | undefined,
): Promise<PipeLogConfigurationParameters> {
  if (!logging) return { Level: 'OFF' };
  await ensureLogGroup(context, logging.logGroupName);
  const accountId = await context.getAccountId();
  const logGroupPrefix = `arn:aws:logs:${context.region}:${accountId}${LOG_GROUP_ARN_PART}`;
  return {
    Level: logging.level,
    IncludeExecutionData: logging.includesExecutionData ? ['ALL'] : [],
    CloudwatchLogsLogDestination: { LogGroupArn: `${logGroupPrefix}${logging.logGroupName}` },
  };
}
