import {
  CreateModelCommand,
  DeleteModelCommand,
  GetModelCommand,
  type Model,
  type PatchOperation,
  paginateGetModels,
  UpdateModelCommand,
} from '@aws-sdk/client-api-gateway';
import type { ApigatewayContext } from '../apigateway-context.js';

export interface RestModel {
  id: string;
  name: string;
  description: string | null;
  contentType: string;
  /** The JSON schema (draft 4) as API Gateway stores it. */
  schema: string;
}

export interface CreateModelInput {
  name: string;
  description: string;
  contentType: string;
  schema: string;
}

export interface UpdateModelInput {
  description: string;
  schema: string;
}

export function toRestModel(model: Model): RestModel {
  return {
    id: model.id ?? '',
    name: model.name ?? '',
    description: model.description || null,
    contentType: model.contentType ?? '',
    schema: model.schema ?? '',
  };
}

export function createRestModelsService(context: ApigatewayContext) {
  const getClient = context.rest;

  async function listModels(restApiId: string): Promise<RestModel[]> {
    const models: RestModel[] = [];
    for await (const page of paginateGetModels({ client: getClient() }, { restApiId })) {
      models.push(...(page.items ?? []).map(toRestModel));
    }
    return models.sort((first, second) => first.name.localeCompare(second.name));
  }

  async function getModel(restApiId: string, modelName: string): Promise<RestModel> {
    return toRestModel(await getClient().send(new GetModelCommand({ restApiId, modelName })));
  }

  async function createModel(restApiId: string, input: CreateModelInput): Promise<RestModel> {
    const created = await getClient().send(
      new CreateModelCommand({
        restApiId,
        name: input.name,
        description: input.description || undefined,
        contentType: input.contentType,
        schema: input.schema,
      }),
    );
    return toRestModel(created);
  }

  /** Only the description and the schema of a model can change, as on the console. */
  async function updateModel(
    restApiId: string,
    modelName: string,
    input: UpdateModelInput,
  ): Promise<RestModel> {
    const current = await getClient().send(new GetModelCommand({ restApiId, modelName }));
    const patchOperations: PatchOperation[] = [];
    if ((current.description ?? '') !== input.description) {
      patchOperations.push({ op: 'replace', path: '/description', value: input.description });
    }
    if ((current.schema ?? '') !== input.schema) {
      patchOperations.push({ op: 'replace', path: '/schema', value: input.schema });
    }
    if (patchOperations.length === 0) return toRestModel(current);
    return toRestModel(
      await getClient().send(new UpdateModelCommand({ restApiId, modelName, patchOperations })),
    );
  }

  async function deleteModel(restApiId: string, modelName: string): Promise<void> {
    await getClient().send(new DeleteModelCommand({ restApiId, modelName }));
  }

  return { listModels, getModel, createModel, updateModel, deleteModel };
}

export type RestModelsService = ReturnType<typeof createRestModelsService>;
