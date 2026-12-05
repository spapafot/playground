import { request } from '../../api/client';
import type { ModelOptions } from './bedrock-types';

export const BEDROCK_API_PATH = '/bedrock';

export function getModelOptions(): Promise<ModelOptions> {
  return request<ModelOptions>(`${BEDROCK_API_PATH}/model-options`);
}
