import type { FoundationModel, ModelOptions, SystemInferenceProfile } from '../bedrock-types';
import type {
  BatchInferenceJob,
  InferenceProfile,
  PromptRouter,
  ProvisionedThroughput,
} from './inference-types';

export const ACCOUNT = '000000000000';
export const HAIKU_ID = 'anthropic.claude-3-haiku-20240307-v1:0';
export const SONNET_ID = 'anthropic.claude-3-5-sonnet-20240620-v1:0';
export const NOVA_PRO_ID = 'amazon.nova-pro-v1:0';

export function modelArn(modelId: string, region = 'us-east-1'): string {
  return `arn:aws:bedrock:${region}::foundation-model/${modelId}`;
}

export function systemProfileArn(profileId: string): string {
  return `arn:aws:bedrock:us-east-1:${ACCOUNT}:inference-profile/${profileId}`;
}

function foundationModel(overrides: Partial<FoundationModel>): FoundationModel {
  return {
    modelId: NOVA_PRO_ID,
    modelArn: modelArn(NOVA_PRO_ID),
    modelName: 'Nova Pro',
    providerName: 'Amazon',
    inputModalities: ['TEXT'],
    outputModalities: ['TEXT'],
    responseStreamingSupported: true,
    customizationsSupported: [],
    inferenceTypesSupported: ['ON_DEMAND'],
    lifecycleStatus: 'ACTIVE',
    ...overrides,
  };
}

function systemProfile(profileId: string, name: string, modelId: string): SystemInferenceProfile {
  return {
    id: profileId,
    arn: systemProfileArn(profileId),
    name,
    description: null,
    status: 'ACTIVE',
    modelArns: [modelArn(modelId), modelArn(modelId, 'us-west-2')],
  };
}

export const HAIKU_PROFILE = systemProfile(
  `us.${HAIKU_ID}`,
  'US Anthropic Claude 3 Haiku',
  HAIKU_ID,
);
export const SONNET_PROFILE = systemProfile(
  `us.${SONNET_ID}`,
  'US Anthropic Claude 3.5 Sonnet',
  SONNET_ID,
);
export const NOVA_PRO_PROFILE = systemProfile(`us.${NOVA_PRO_ID}`, 'US Nova Pro', NOVA_PRO_ID);

/** Like the emulator: the catalog lists Nova Pro but not the Claude 3 models of the profiles. */
export const MODEL_OPTIONS: ModelOptions = {
  models: [
    foundationModel({}),
    foundationModel({
      modelId: 'anthropic.claude-haiku-4-5-20251001-v1:0',
      modelArn: modelArn('anthropic.claude-haiku-4-5-20251001-v1:0'),
      modelName: 'Claude Haiku 4.5',
      providerName: 'Anthropic',
    }),
  ],
  inferenceProfiles: [HAIKU_PROFILE, SONNET_PROFILE, NOVA_PRO_PROFILE],
};

export function createProfile(overrides: Partial<InferenceProfile> = {}): InferenceProfile {
  return {
    id: HAIKU_PROFILE.id,
    arn: HAIKU_PROFILE.arn,
    name: HAIKU_PROFILE.name,
    description: 'Routes requests to Anthropic Claude 3 Haiku in us-east-1 and us-west-2.',
    status: 'ACTIVE',
    type: 'SYSTEM_DEFINED',
    models: [
      { modelArn: modelArn(HAIKU_ID), modelId: HAIKU_ID, region: 'us-east-1' },
      { modelArn: modelArn(HAIKU_ID, 'us-west-2'), modelId: HAIKU_ID, region: 'us-west-2' },
    ],
    createdAt: '2024-08-26T00:00:00.000Z',
    updatedAt: '2024-08-26T00:00:00.000Z',
    ...overrides,
  };
}

export const APP_PROFILE_ID = '000009eecwqu';

export function createApplicationProfile(overrides: Partial<InferenceProfile> = {}) {
  return createProfile({
    id: APP_PROFILE_ID,
    arn: `arn:aws:bedrock:us-east-1:${ACCOUNT}:application-inference-profile/${APP_PROFILE_ID}`,
    name: 'lc-team-chat',
    description: 'Team chat',
    type: 'APPLICATION',
    models: [{ modelArn: modelArn(NOVA_PRO_ID), modelId: NOVA_PRO_ID, region: 'us-east-1' }],
    createdAt: '2026-11-20T18:33:04.870Z',
    updatedAt: '2026-11-20T18:33:04.870Z',
    ...overrides,
  });
}

export const CUSTOM_ROUTER_ARN = `arn:aws:bedrock:us-east-1:${ACCOUNT}:default-prompt-router/0000059deacz`;
export const DEFAULT_ROUTER_ARN = `arn:aws:bedrock:us-east-1:${ACCOUNT}:default-prompt-router/anthropic.claude:1`;

export function createRouter(overrides: Partial<PromptRouter> = {}): PromptRouter {
  return {
    arn: DEFAULT_ROUTER_ARN,
    name: 'Anthropic Prompt Router',
    description: 'Routes requests among models in the Claude family',
    status: 'AVAILABLE',
    type: 'default',
    modelArns: [HAIKU_PROFILE.arn, SONNET_PROFILE.arn],
    fallbackModelArn: SONNET_PROFILE.arn,
    responseQualityDifference: 0,
    createdAt: '2024-11-20T00:00:00.000Z',
    updatedAt: '2024-11-20T00:00:00.000Z',
    ...overrides,
  };
}

export function createCustomRouter(overrides: Partial<PromptRouter> = {}): PromptRouter {
  return createRouter({
    arn: CUSTOM_ROUTER_ARN,
    name: 'lc-router',
    description: null,
    type: 'custom',
    responseQualityDifference: 25,
    createdAt: '2026-11-20T18:34:59.566Z',
    updatedAt: '2026-11-20T18:34:59.566Z',
    ...overrides,
  });
}

export const JOB_ID = '00000j780jz4';

export function createJob(overrides: Partial<BatchInferenceJob> = {}): BatchInferenceJob {
  return {
    arn: `arn:aws:bedrock:us-east-1:${ACCOUNT}:model-invocation-job/${JOB_ID}`,
    id: JOB_ID,
    name: 'lc-batch-job',
    modelId: NOVA_PRO_ID,
    roleArn: `arn:aws:iam::${ACCOUNT}:role/lc-batch-role`,
    status: 'Completed',
    message: null,
    invocationType: 'InvokeModel',
    inputS3Uri: 's3://lc-bucket/in/records.jsonl',
    inputFormat: null,
    outputS3Uri: 's3://lc-bucket/out/',
    submitTime: '2026-11-20T18:33:04.930Z',
    lastModifiedTime: '2026-11-20T18:33:15.930Z',
    endTime: '2026-11-20T18:33:15.930Z',
    timeoutHours: 24,
    expirationTime: '2026-11-21T18:33:04.930Z',
    records: { total: 2, processed: 2, success: 2, error: 0 },
    ...overrides,
  };
}

export const API = {
  modelOptions: '/api/bedrock/model-options',
  systemProfiles: '/api/bedrock/inference-profiles?type=SYSTEM_DEFINED',
  applicationProfiles: '/api/bedrock/inference-profiles?type=APPLICATION',
  profiles: '/api/bedrock/inference-profiles',
  profile: (id: string) => `/api/bedrock/inference-profiles/${encodeURIComponent(id)}`,
  defaultRouters: '/api/bedrock/prompt-routers?type=default',
  customRouters: '/api/bedrock/prompt-routers?type=custom',
  routers: '/api/bedrock/prompt-routers',
  router: (arn: string) => `/api/bedrock/prompt-routers/${encodeURIComponent(arn)}`,
  jobs: '/api/bedrock/batch-inference-jobs',
  job: (id: string) => `/api/bedrock/batch-inference-jobs/${encodeURIComponent(id)}`,
  serviceRoles: '/api/bedrock/service-roles',
  buckets: '/api/bedrock/s3-buckets',
};

export const COMMAND_ID = 'cohere.command-text-v14:7:4k';
export const COMMAND_MODEL = foundationModel({
  modelId: COMMAND_ID,
  modelArn: modelArn(COMMAND_ID),
  modelName: 'Command',
  providerName: 'Cohere',
  inferenceTypesSupported: ['PROVISIONED'],
});

export const THROUGHPUT_ARN = `arn:aws:bedrock:us-east-1:${ACCOUNT}:provisioned-model/00000abc1234`;

export function createThroughput(
  overrides: Partial<ProvisionedThroughput> = {},
): ProvisionedThroughput {
  return {
    arn: THROUGHPUT_ARN,
    name: 'lc-throughput',
    status: 'InService',
    failureMessage: null,
    modelArn: modelArn(COMMAND_ID),
    modelUnits: 2,
    commitmentTerm: 'OneMonth',
    commitmentEndsAt: '2026-12-20T18:33:04.870Z',
    createdAt: '2026-11-20T18:33:04.870Z',
    updatedAt: '2026-11-20T18:33:04.870Z',
    ...overrides,
  };
}
