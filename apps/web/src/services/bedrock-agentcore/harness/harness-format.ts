import { EMPTY_VALUE } from '../../../config';
import { formatList } from '../components/value-lists';
import type { Harness, HarnessMemory, HarnessModelProvider, HarnessTool } from './harness-types';

const TOOL_TYPES: Record<string, string> = {
  agentcore_browser: 'Browser',
  agentcore_code_interpreter: 'Code interpreter',
  agentcore_gateway: 'Gateway',
  inline_function: 'Inline function',
  remote_mcp: 'Remote MCP server',
};

export const PROVIDER_LABELS: Record<HarnessModelProvider, string> = {
  BEDROCK: 'Bedrock',
  OPENAI: 'OpenAI',
  GEMINI: 'Gemini',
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
    : `${model.modelId} (${PROVIDER_LABELS[model.provider]})`;
}

/** The ID of the memory that the service made for the harness and keeps for it. */
export function managedMemoryId(memory: HarnessMemory | null | undefined): string | null {
  return memory?.type === 'MANAGED' && memory.arn ? resourceId(memory.arn) : null;
}

/** "Temperature: 0.5, Top P: 0.9" */
export function formatInference(inference: Harness['inference']): string {
  const { temperature, topP, maxTokens, additionalParams } = inference;
  const settings = {
    Temperature: temperature,
    'Top P': topP,
    'Max. tokens': maxTokens,
    ...additionalParams,
  };
  return formatList(
    Object.entries(settings).flatMap(([name, value]) =>
      value === null
        ? []
        : [`${name}: ${typeof value === 'string' ? value : JSON.stringify(value)}`],
    ),
  );
}

export function formatTruncation(strategy: string | null): string {
  return strategy ? (TRUNCATION_STRATEGIES[strategy] ?? strategy) : EMPTY_VALUE;
}
