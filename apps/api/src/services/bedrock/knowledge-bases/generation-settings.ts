import type { InferenceConfig, PromptTemplate } from '@aws-sdk/client-bedrock-agent-runtime';
import { z } from 'zod';

const MAX_PROMPT_LENGTH = 4000;
const MAX_TOKENS = 65_536;
const MAX_STOP_SEQUENCES = 4;
const MAX_STOP_SEQUENCE_LENGTH = 1000;

/** The prompt and the inference parameters of one model call. What is left out keeps its default. */
export const modelStepSchema = z.object({
  promptTemplate: z.string().trim().min(1).max(MAX_PROMPT_LENGTH).optional(),
  maxTokens: z.number().int().min(1).max(MAX_TOKENS).optional(),
  stopSequences: z
    .array(z.string().min(1).max(MAX_STOP_SEQUENCE_LENGTH))
    .max(MAX_STOP_SEQUENCES)
    .optional(),
  temperature: z.number().min(0).max(1).optional(),
  topP: z.number().min(0).max(1).optional(),
});

export type ModelStep = z.infer<typeof modelStepSchema>;

/** Generation and orchestration take the same two parts. */
export function toModelStepConfiguration({ promptTemplate, ...textInferenceConfig }: ModelStep): {
  promptTemplate?: PromptTemplate;
  inferenceConfig: InferenceConfig;
} {
  return {
    promptTemplate: promptTemplate ? { textPromptTemplate: promptTemplate } : undefined,
    inferenceConfig: { textInferenceConfig },
  };
}
