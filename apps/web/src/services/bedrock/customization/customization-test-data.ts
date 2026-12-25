import type { FoundationModel, ModelOptions } from '../bedrock-types';
import type {
  CustomizationJob,
  CustomModel,
  InvocationLogging,
  LogGroup,
  ModelCopyJob,
} from './customization-types';

export const ACCOUNT = '000000000000';
export const NOVA_MICRO_ID = 'amazon.nova-micro-v1:0';
export const NOVA_PRO_ID = 'amazon.nova-pro-v1:0';
export const HAIKU_ID = 'anthropic.claude-3-haiku-20240307-v1:0';
export const BASE_MODEL_ARN = `arn:aws:bedrock:us-east-1::foundation-model/${NOVA_MICRO_ID}`;
export const MODEL_ARN = `arn:aws:bedrock:us-east-1:${ACCOUNT}:custom-model/${NOVA_MICRO_ID}/000007aa1nj0`;
export const JOB_ARN = `arn:aws:bedrock:us-east-1:${ACCOUNT}:model-customization-job/${NOVA_MICRO_ID}/000005aa1nj0`;
export const ROLE_ARN = `arn:aws:iam::${ACCOUNT}:role/lc-customization-role`;
export const LOG_GROUP_NAME = '/lc/bedrock-invocations';

function foundationModel(overrides: Partial<FoundationModel>): FoundationModel {
  return {
    modelId: NOVA_MICRO_ID,
    modelArn: BASE_MODEL_ARN,
    modelName: 'Nova Micro',
    providerName: 'Amazon',
    inputModalities: ['TEXT'],
    outputModalities: ['TEXT'],
    responseStreamingSupported: true,
    customizationsSupported: ['FINE_TUNING', 'DISTILLATION'],
    inferenceTypesSupported: ['ON_DEMAND', 'PROVISIONED'],
    lifecycleStatus: 'ACTIVE',
    ...overrides,
  };
}

/** Both Nova models can be fine-tuned; Claude 3 Haiku cannot, as in the emulator's catalog. */
export const MODEL_OPTIONS: ModelOptions = {
  models: [
    foundationModel({}),
    foundationModel({
      modelId: NOVA_PRO_ID,
      modelArn: `arn:aws:bedrock:us-east-1::foundation-model/${NOVA_PRO_ID}`,
      modelName: 'Nova Pro',
    }),
    foundationModel({
      modelId: HAIKU_ID,
      modelArn: `arn:aws:bedrock:us-east-1::foundation-model/${HAIKU_ID}`,
      modelName: 'Claude 3 Haiku',
      providerName: 'Anthropic',
      customizationsSupported: [],
      inferenceTypesSupported: ['ON_DEMAND'],
    }),
  ],
  inferenceProfiles: [],
};

export function createCustomModel(overrides: Partial<CustomModel> = {}): CustomModel {
  return {
    arn: MODEL_ARN,
    name: 'lc-model',
    status: 'Active',
    baseModelArn: BASE_MODEL_ARN,
    baseModelId: NOVA_MICRO_ID,
    customizationType: 'FINE_TUNING',
    copiedFromArn: null,
    creationTime: '2026-11-20T19:48:14.121Z',
    jobArn: JOB_ARN,
    jobName: 'lc-job',
    hyperParameters: { learningRate: '0.00001', epochCount: '2' },
    trainingDataS3Uri: 's3://lc-bucket/train/data.jsonl',
    invocationLogs: null,
    distillation: null,
    validationDataS3Uris: [],
    outputDataS3Uri: 's3://lc-bucket/output/',
    kmsKeyArn: null,
    failureMessage: null,
    ...overrides,
  };
}

export function createCopyJob(overrides: Partial<ModelCopyJob> = {}): ModelCopyJob {
  return {
    arn: `arn:aws:bedrock:us-east-1:${ACCOUNT}:model-copy-job/000003f2wwnc`,
    status: 'Completed',
    sourceModelArn: MODEL_ARN,
    sourceModelName: 'lc-model',
    targetModelArn: `arn:aws:bedrock:us-east-1:${ACCOUNT}:custom-model/${NOVA_MICRO_ID}/00000nf2wwnc`,
    targetModelName: 'lc-copy',
    failureMessage: null,
    creationTime: '2026-11-20T20:00:00.000Z',
    ...overrides,
  };
}

export function createJob(overrides: Partial<CustomizationJob> = {}): CustomizationJob {
  return {
    arn: JOB_ARN,
    name: 'lc-job',
    status: 'Completed',
    customizationType: 'FINE_TUNING',
    baseModelArn: BASE_MODEL_ARN,
    baseModelId: NOVA_MICRO_ID,
    customModelArn: MODEL_ARN,
    customModelName: 'lc-model',
    creationTime: '2026-11-20T19:48:13.621Z',
    lastModifiedTime: '2026-11-20T19:48:14.121Z',
    endTime: '2026-11-20T19:48:14.121Z',
    roleArn: ROLE_ARN,
    failureMessage: null,
    hyperParameters: { epochCount: '2' },
    trainingDataS3Uri: 's3://lc-bucket/train/data.jsonl',
    invocationLogs: null,
    distillation: null,
    validationDataS3Uris: ['s3://lc-bucket/validation/data.jsonl'],
    outputDataS3Uri: 's3://lc-bucket/output/',
    kmsKeyArn: null,
    vpc: null,
    ...overrides,
  };
}

export function createLoggingConfig(overrides: Partial<InvocationLogging> = {}): InvocationLogging {
  return {
    s3Uri: 's3://lc-logs/invocations',
    cloudWatch: null,
    dataTypes: { text: true, image: true, embedding: true, video: true, audio: false },
    ...overrides,
  };
}

export const LOG_GROUPS: LogGroup[] = [
  { name: LOG_GROUP_NAME, arn: null, creationTime: '2026-11-20T18:00:00.000Z' },
];

export const API = {
  modelOptions: '/api/bedrock/model-options',
  models: '/api/bedrock/custom-models',
  model: (arn: string) => `/api/bedrock/custom-models/${encodeURIComponent(arn)}`,
  copy: (arn: string) => `/api/bedrock/custom-models/${encodeURIComponent(arn)}/copy`,
  copyJobs: '/api/bedrock/model-copy-jobs',
  jobs: '/api/bedrock/customization-jobs',
  job: (arn: string) => `/api/bedrock/customization-jobs/${encodeURIComponent(arn)}`,
  dataRetention: '/api/bedrock/data-retention',
  logging: '/api/bedrock/invocation-logging',
  logGroups: '/api/bedrock/invocation-logging/log-groups',
  serviceRoles: '/api/bedrock/service-roles',
  buckets: '/api/bedrock/s3-buckets',
};
