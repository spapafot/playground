import {
  type DataRetentionMode,
  GetAccountDataRetentionCommand,
  PutAccountDataRetentionCommand,
} from '@aws-sdk/client-bedrock';
import type { BedrockContext } from '../bedrock-context.js';

export interface DataRetentionDto {
  mode: string | null;
}

export async function getDataRetention({ bedrock }: BedrockContext): Promise<DataRetentionDto> {
  const { mode } = await bedrock().send(new GetAccountDataRetentionCommand({}));
  return { mode: mode ?? null };
}

export async function putDataRetention(
  { bedrock }: BedrockContext,
  mode: DataRetentionMode,
): Promise<void> {
  await bedrock().send(new PutAccountDataRetentionCommand({ mode }));
}
