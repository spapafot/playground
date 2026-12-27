import { request } from '../../../api/client';
import { BEDROCK_API_PATH } from '../bedrock-api';
import type { SaveTagsInput, Tags } from '../bedrock-types';
import type { CreatePromptInput, Prompt, PromptSummary, UpdatePromptInput } from './prompt-types';

const PROMPTS_PATH = `${BEDROCK_API_PATH}/prompts`;

function promptPath(promptId: string): string {
  return `${PROMPTS_PATH}/${encodeURIComponent(promptId)}`;
}

function versionPath(promptId: string, version: string): string {
  return `${promptPath(promptId)}/versions/${encodeURIComponent(version)}`;
}

export const promptApi = {
  list: async (): Promise<PromptSummary[]> =>
    (await request<{ prompts: PromptSummary[] }>(PROMPTS_PATH)).prompts,

  get: async (promptId: string): Promise<Prompt> =>
    (await request<{ prompt: Prompt }>(promptPath(promptId))).prompt,

  create: async (input: CreatePromptInput): Promise<Prompt> =>
    (await request<{ prompt: Prompt }>(PROMPTS_PATH, { method: 'POST', body: input })).prompt,

  update: async (promptId: string, input: UpdatePromptInput): Promise<Prompt> =>
    (await request<{ prompt: Prompt }>(promptPath(promptId), { method: 'PATCH', body: input }))
      .prompt,

  delete: (promptId: string): Promise<void> =>
    request<void>(promptPath(promptId), { method: 'DELETE' }),

  listVersions: async (promptId: string): Promise<PromptSummary[]> =>
    (await request<{ versions: PromptSummary[] }>(`${promptPath(promptId)}/versions`)).versions,

  getVersion: async (promptId: string, version: string): Promise<Prompt> =>
    (await request<{ prompt: Prompt }>(versionPath(promptId, version))).prompt,

  createVersion: async (promptId: string, description: string): Promise<PromptSummary> =>
    (
      await request<{ version: PromptSummary }>(`${promptPath(promptId)}/versions`, {
        method: 'POST',
        body: { description },
      })
    ).version,

  deleteVersion: (promptId: string, version: string): Promise<void> =>
    request<void>(versionPath(promptId, version), { method: 'DELETE' }),

  getTags: async (promptId: string): Promise<Tags> =>
    (await request<{ tags: Tags }>(`${promptPath(promptId)}/tags`)).tags,

  setTags: (promptId: string, input: SaveTagsInput): Promise<void> =>
    request<void>(`${promptPath(promptId)}/tags`, { method: 'PUT', body: input }),
};
