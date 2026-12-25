import { EMPTY_VALUE } from '../../../config';
import type { Harness, HarnessMemory, HarnessModelProvider, HarnessTool } from './harness-types';

const TOOL_TYPES: Record<string, string> = {
  agentcore_browser: 'Browser',
  agentcore_code_interpreter: 'Code interpreter',
  agentcore_gateway: 'Gateway',
  inline_function: 'Inline function',
  remote_mcp: 'Remote MCP server',
};

const PROVIDERS: Record<HarnessModelProvider, string> = {
  BEDROCK: 'Amazon Bedrock',
  OPENAI: 'OpenAI',
  GEMINI: 'Google Gemini',
  LITELLM: 'LiteLLM',
};

const TRUNCATION_STRATEGIES: Record<string, string> = {
  none: 'None',
  sliding_window: 'Sliding window',
  summarization: 'Summarization',
};

export function formatToolType(type: string): string {
  return TOOL_TYPES[type] ?? type;
}

/** The ID of a resource at the end of its ARN. */
export function resourceId(arn: string): string {
  return arn.split('/').at(-1) ?? arn;
}

/** The resource behind a tool, for example a gateway. */
export function formatToolResource({ type, arn }: HarnessTool): string {
  if (arn) return resourceId(arn);
  const hasBuiltIn = type === 'agentcore_browser' || type === 'agentcore_code_interpreter';
  return hasBuiltIn ? 'AWS built-in' : EMPTY_VALUE;
}

export function formatModel(model: Harness['model']): string {
  if (!model) return EMPTY_VALUE;
  return model.provider === 'BEDROCK'
    ? model.modelId
    : `${model.modelId} (${PROVIDERS[model.provider]})`;
}

export function formatMemory(memory: HarnessMemory | null): string {
  switch (memory?.type) {
    case 'MANAGED':
      return memory.arn ? `Managed memory (${resourceId(memory.arn)})` : 'Managed memory';
    case 'EXISTING':
      return resourceId(memory.arn ?? '');
    default:
      return 'No memory';
  }
}

/** The ID of the memory that the service made for the harness and keeps for it. */
export function managedMemoryId(memory: HarnessMemory | null | undefined): string | null {
  return memory?.type === 'MANAGED' && memory.arn ? resourceId(memory.arn) : null;
}

export function formatTruncation(strategy: string | null): string {
  return strategy ? (TRUNCATION_STRATEGIES[strategy] ?? strategy) : EMPTY_VALUE;
}
