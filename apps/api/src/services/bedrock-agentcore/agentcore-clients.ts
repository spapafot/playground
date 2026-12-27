import { BedrockAgentCoreClient } from '@aws-sdk/client-bedrock-agentcore';
import { BedrockAgentCoreControlClient } from '@aws-sdk/client-bedrock-agentcore-control';
import type { BaseClientConfig } from '../../emulator/client-factory.js';
import { addEpochTimestampFix } from '../../emulator/epoch-timestamps.js';
import { addEventTimestampFix } from './memory-contents/event-timestamps.js';

/**
 * The commands whose responses the emulator (release 1.0.533) dates as epoch numbers where the
 * SDK expects RFC 3339 strings. Other AgentCore shapes (memories, OAuth2 providers) are epoch
 * numbers by model and must not be rewritten, so the fix applies to these commands only. Add a
 * command here when its call fails with "RFC-3339 date-times must be expressed as strings".
 */
export const CONTROL_COMMANDS_WITH_EPOCH_DATES = [
  'ListBrowsersCommand',
  'CreateAgentRuntimeEndpointCommand',
  'GetAgentRuntimeEndpointCommand',
  'ListAgentRuntimeEndpointsCommand',
  'UpdateAgentRuntimeEndpointCommand',
] as const;
export const DATA_COMMANDS_WITH_EPOCH_DATES = [
  'StartBatchEvaluationCommand',
  'GetBatchEvaluationCommand',
  'ListBatchEvaluationsCommand',
  'StopBatchEvaluationCommand',
  'DeleteBatchEvaluationCommand',
] as const;

export function createAgentCoreControlClient(
  baseConfig: BaseClientConfig,
): BedrockAgentCoreControlClient {
  return addEpochTimestampFix(
    new BedrockAgentCoreControlClient(baseConfig),
    CONTROL_COMMANDS_WITH_EPOCH_DATES,
  );
}

export function createAgentCoreDataClient(baseConfig: BaseClientConfig): BedrockAgentCoreClient {
  return addEpochTimestampFix(
    addEventTimestampFix(new BedrockAgentCoreClient(baseConfig)),
    DATA_COMMANDS_WITH_EPOCH_DATES,
  );
}
