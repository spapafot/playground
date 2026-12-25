import type { FoundationModel, ModelOptions } from '../../bedrock-types';

function foundationModel(modelId: string, overrides: Partial<FoundationModel>): FoundationModel {
  return {
    modelId,
    modelArn: `arn:aws:bedrock:us-east-1::foundation-model/${modelId}`,
    modelName: modelId,
    providerName: 'Amazon',
    inputModalities: ['TEXT'],
    outputModalities: ['EMBEDDING'],
    responseStreamingSupported: null,
    customizationsSupported: [],
    inferenceTypesSupported: ['ON_DEMAND'],
    lifecycleStatus: 'ACTIVE',
    ...overrides,
  };
}

export const TITAN_V1 = foundationModel('amazon.titan-embed-text-v1', {
  modelName: 'Titan Embeddings G1 - Text',
});
export const TITAN_V2 = foundationModel('amazon.titan-embed-text-v2:0', {
  modelName: 'Titan Text Embeddings V2',
});
export const TITAN_IMAGE = foundationModel('amazon.titan-embed-image-v1', {
  modelName: 'Titan Multimodal Embeddings G1',
  inputModalities: ['TEXT', 'IMAGE'],
});
export const NOVA_LITE = foundationModel('amazon.nova-lite-v1:0', {
  modelName: 'Nova Lite',
  inputModalities: ['TEXT', 'IMAGE'],
  outputModalities: ['TEXT'],
});

export const MODEL_OPTIONS: ModelOptions = {
  models: [TITAN_V1, TITAN_V2, TITAN_IMAGE, NOVA_LITE],
  inferenceProfiles: [],
};
