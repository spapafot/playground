import type { FoundationModel, ModelOptions, SystemInferenceProfile } from '../bedrock-types';

const FOUNDATION_MODEL_ARN_PREFIX = 'arn:aws:bedrock:us-east-1::foundation-model/';

export function createFoundationModel(overrides: Partial<FoundationModel> = {}): FoundationModel {
  const modelId = overrides.modelId ?? 'anthropic.claude-sonnet-4-5-20250929-v1:0';
  return {
    modelId,
    modelArn: `${FOUNDATION_MODEL_ARN_PREFIX}${modelId}`,
    modelName: 'Claude Sonnet 4.5',
    providerName: 'Anthropic',
    inputModalities: ['TEXT', 'IMAGE'],
    outputModalities: ['TEXT'],
    responseStreamingSupported: true,
    customizationsSupported: [],
    inferenceTypesSupported: ['ON_DEMAND'],
    lifecycleStatus: 'ACTIVE',
    ...overrides,
  };
}

export const claudeSonnet = createFoundationModel();
export const novaMicro = createFoundationModel({
  modelId: 'amazon.nova-micro-v1:0',
  modelName: 'Nova Micro',
  providerName: 'Amazon',
  inputModalities: ['TEXT'],
  customizationsSupported: ['FINE_TUNING', 'DISTILLATION'],
  inferenceTypesSupported: ['ON_DEMAND', 'PROVISIONED'],
});
export const titanEmbed = createFoundationModel({
  modelId: 'amazon.titan-embed-text-v2:0',
  modelName: 'Titan Text Embeddings V2',
  providerName: 'Amazon',
  inputModalities: ['TEXT'],
  outputModalities: ['EMBEDDING'],
  responseStreamingSupported: false,
});
export const commandLight = createFoundationModel({
  modelId: 'cohere.command-light-text-v14',
  modelName: 'Command Light',
  providerName: 'Cohere',
  inputModalities: ['TEXT'],
  lifecycleStatus: 'LEGACY',
});

export const novaMicroProfile: SystemInferenceProfile = {
  id: 'us.amazon.nova-micro-v1:0',
  arn: 'arn:aws:bedrock:us-east-1:000000000000:inference-profile/us.amazon.nova-micro-v1:0',
  name: 'US Nova Micro',
  description: null,
  status: 'ACTIVE',
  modelArns: [
    `${FOUNDATION_MODEL_ARN_PREFIX}amazon.nova-micro-v1:0`,
    'arn:aws:bedrock:us-west-2::foundation-model/amazon.nova-micro-v1:0',
  ],
};

export const catalogModels: FoundationModel[] = [novaMicro, titanEmbed, claudeSonnet, commandLight];

export const modelOptions: ModelOptions = {
  models: catalogModels,
  inferenceProfiles: [novaMicroProfile],
};
