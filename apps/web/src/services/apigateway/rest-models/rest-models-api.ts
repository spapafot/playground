import { request } from '../../../api/client';
import { restApiApiPath } from '../apigateway-api';
import type { CreateModelInput, RestModel, UpdateModelInput } from './rest-models-types';

function modelsPath(apiId: string): string {
  return `${restApiApiPath(apiId)}/models`;
}

function modelPath(apiId: string, modelName: string): string {
  return `${modelsPath(apiId)}/${encodeURIComponent(modelName)}`;
}

export const restModelsApi = {
  list: async (apiId: string): Promise<RestModel[]> =>
    (await request<{ models: RestModel[] }>(modelsPath(apiId))).models,
  get: async (apiId: string, modelName: string): Promise<RestModel> =>
    (await request<{ model: RestModel }>(modelPath(apiId, modelName))).model,
  create: async (apiId: string, input: CreateModelInput): Promise<RestModel> =>
    (
      await request<{ model: RestModel }>(modelsPath(apiId), {
        method: 'POST',
        body: input,
      })
    ).model,
  update: async (apiId: string, modelName: string, input: UpdateModelInput): Promise<RestModel> =>
    (
      await request<{ model: RestModel }>(modelPath(apiId, modelName), {
        method: 'PUT',
        body: input,
      })
    ).model,
  remove: (apiId: string, modelName: string): Promise<void> =>
    request<void>(modelPath(apiId, modelName), { method: 'DELETE' }),
};
