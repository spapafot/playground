import { request } from '../../../api/client';
import { BEDROCK_API_PATH } from '../bedrock-api';
import type { FoundationModel } from '../bedrock-types';
import type {
  ConverseReply,
  ConverseRequest,
  CountTokensRequest,
  TokenCount,
} from './catalog-types';

const FOUNDATION_MODELS_PATH = `${BEDROCK_API_PATH}/foundation-models`;
const RUNTIME_PATH = `${BEDROCK_API_PATH}/runtime`;

export const catalogApi = {
  listFoundationModels: async (): Promise<FoundationModel[]> =>
    (await request<{ models: FoundationModel[] }>(FOUNDATION_MODELS_PATH)).models,

  getFoundationModel: async (modelId: string): Promise<FoundationModel> =>
    (
      await request<{ model: FoundationModel }>(
        `${FOUNDATION_MODELS_PATH}/${encodeURIComponent(modelId)}`,
      )
    ).model,

  converse: async (input: ConverseRequest): Promise<ConverseReply> =>
    (
      await request<{ reply: ConverseReply }>(`${RUNTIME_PATH}/converse`, {
        method: 'POST',
        body: input,
      })
    ).reply,

  countTokens: (input: CountTokensRequest): Promise<TokenCount> =>
    request<TokenCount>(`${RUNTIME_PATH}/count-tokens`, { method: 'POST', body: input }),
};
