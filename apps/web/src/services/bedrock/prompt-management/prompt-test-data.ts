import type { Prompt, PromptSummary } from './prompt-types';

export const PROMPT_ID = 'PROMPT1234';
export const PROMPTS_API = '/api/bedrock/prompts';
export const PROMPT_API = `${PROMPTS_API}/${PROMPT_ID}`;
export const PROMPT_PATH = `/bedrock/prompt-management/${PROMPT_ID}`;
export const BUILDER_PATH = `${PROMPT_PATH}/builder`;
export const MODEL_ID = 'amazon.nova-pro-v1:0';
export const KMS_KEY_ARN =
  'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';

export function promptSummary(overrides: Partial<PromptSummary> = {}): PromptSummary {
  return {
    id: PROMPT_ID,
    arn: `arn:aws:bedrock:us-east-1:000000000000:prompt/${PROMPT_ID}`,
    name: 'lc-prompt',
    description: 'Summaries',
    version: 'DRAFT',
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:05:00.000Z',
    ...overrides,
  };
}

export function prompt(overrides: Partial<Prompt> = {}): Prompt {
  return {
    ...promptSummary(),
    kmsKeyArn: null,
    modelId: MODEL_ID,
    agentArn: null,
    template: {
      type: 'TEXT',
      system: '',
      messages: [{ role: 'user', text: 'Summarize {{topic}}' }],
      variables: ['topic'],
      hasOtherContent: false,
      hasCachePoint: false,
    },
    temperature: 0.5,
    topP: null,
    maxTokens: 300,
    stopSequences: [],
    additionalModelRequestFields: null,
    toolNames: [],
    ...overrides,
  };
}

/** A prompt right after "Create prompt". */
export function emptyPrompt(): Prompt {
  return prompt({ modelId: null, template: null, temperature: null, maxTokens: null });
}

export function textTemplate(text: string) {
  return { system: '', messages: [{ role: 'user', text }] };
}
