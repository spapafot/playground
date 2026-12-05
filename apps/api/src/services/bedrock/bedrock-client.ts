import { BedrockClient } from '@aws-sdk/client-bedrock';
import type { BaseClientConfig } from '../../emulator/client-factory.js';
import { addEpochTimestampFix } from '../../emulator/epoch-timestamps.js';

/** The control plane client, with the emulator's epoch dates rewritten (see epoch-timestamps). */
export function createBedrockClient(baseConfig: BaseClientConfig): BedrockClient {
  return addEpochTimestampFix(new BedrockClient(baseConfig));
}
