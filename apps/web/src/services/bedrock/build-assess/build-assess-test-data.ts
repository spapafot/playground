import type { FoundationModel, ModelOptions } from '../bedrock-types';
import { defaultStandardOutput } from './build-assess-format';
import type {
  Blueprint,
  BlueprintStageDetails,
  BlueprintSummary,
  BlueprintVersion,
  EvaluationJob,
  EvaluationJobSummary,
  EvaluationResult,
  Project,
  ProjectSummary,
} from './build-assess-types';

export const ACCOUNT = '000000000000';
export const PROJECT_ID = '249ce47f-0000000000000009';
export const PROJECT_ARN = `arn:aws:bedrock:us-east-1:${ACCOUNT}:data-automation-project/${PROJECT_ID}`;
export const BLUEPRINT_ID = '20225f9a-0000000000000007';
export const BLUEPRINT_ARN = `arn:aws:bedrock:us-east-1:${ACCOUNT}:blueprint/${BLUEPRINT_ID}`;
export const PHOTO_BLUEPRINT_ARN = `arn:aws:bedrock:us-east-1:${ACCOUNT}:blueprint/20980823-0000000000000008`;
export const JOB_ID = '00000cecjnnh';
export const JOB_ARN = `arn:aws:bedrock:us-east-1:${ACCOUNT}:evaluation-job/${JOB_ID}`;
export const ROLE_ARN = `arn:aws:iam::${ACCOUNT}:role/lc-eval-role`;
export const NOVA_PRO_ID = 'amazon.nova-pro-v1:0';
export const SCHEMA = JSON.stringify({
  description: 'An invoice',
  class: 'Invoice',
  type: 'object',
  properties: {},
});

export function createProjectSummary(overrides: Partial<ProjectSummary> = {}): ProjectSummary {
  return {
    arn: PROJECT_ARN,
    id: PROJECT_ID,
    name: 'lc-invoices',
    description: 'Invoices and receipts',
    stage: 'LIVE',
    type: 'ASYNC',
    status: 'COMPLETED',
    libraryArn: null,
    createdAt: '2026-11-20T19:49:20.614Z',
    lastModifiedAt: '2026-11-20T19:49:22.614Z',
    ...overrides,
  };
}

export function createProject(overrides: Partial<Project> = {}): Project {
  return {
    ...createProjectSummary(),
    standardOutput: defaultStandardOutput(),
    blueprints: [{ arn: BLUEPRINT_ARN, id: BLUEPRINT_ID, stage: null, version: null }],
    ...overrides,
  };
}

export function createBlueprintSummary(
  overrides: Partial<BlueprintSummary> = {},
): BlueprintSummary {
  return {
    arn: BLUEPRINT_ARN,
    id: BLUEPRINT_ID,
    name: 'lc-invoice',
    type: 'DOCUMENT',
    stage: 'LIVE',
    latestVersion: '2',
    description: 'An invoice',
    className: 'Invoice',
    createdAt: '2026-11-20T19:49:20.539Z',
    lastModifiedAt: '2026-11-20T19:49:20.539Z',
    ...overrides,
  };
}

export function createBlueprint(overrides: Partial<Blueprint> = {}): Blueprint {
  return { ...createBlueprintSummary(), stages: [createBlueprintStage()], ...overrides };
}

export function createBlueprintStage(
  overrides: Partial<BlueprintStageDetails> = {},
): BlueprintStageDetails {
  return {
    stage: 'LIVE',
    description: 'An invoice',
    className: 'Invoice',
    schema: SCHEMA,
    kmsKeyId: null,
    lastModifiedAt: '2026-11-20T19:49:20.539Z',
    ...overrides,
  };
}

export function createBlueprintVersion(
  overrides: Partial<BlueprintVersion> = {},
): BlueprintVersion {
  return {
    version: '2',
    stage: 'LIVE',
    description: 'An invoice',
    className: 'Invoice',
    schema: SCHEMA,
    lastModifiedAt: '2026-11-20T19:49:21.000Z',
    ...overrides,
  };
}

export function createJobSummary(
  overrides: Partial<EvaluationJobSummary> = {},
): EvaluationJobSummary {
  return {
    arn: JOB_ARN,
    id: JOB_ID,
    name: 'lc-eval',
    status: 'Completed',
    jobType: 'Automated',
    applicationType: 'ModelEvaluation',
    taskTypes: ['QuestionAndAnswer'],
    modelIdentifiers: [NOVA_PRO_ID],
    knowledgeBaseIds: [],
    ownResponsesNames: [],
    evaluatorModelIdentifiers: [],
    createdAt: '2026-11-20T19:50:47.867Z',
    ...overrides,
  };
}

export function createJob(overrides: Partial<EvaluationJob> = {}): EvaluationJob {
  return {
    arn: JOB_ARN,
    id: JOB_ID,
    name: 'lc-eval',
    description: 'Nightly check',
    status: 'Completed',
    jobType: 'Automated',
    applicationType: 'ModelEvaluation',
    roleArn: ROLE_ARN,
    createdAt: '2026-11-20T19:50:47.867Z',
    lastModifiedAt: '2026-11-20T19:50:50.867Z',
    failureMessages: [],
    models: [{ modelIdentifier: NOVA_PRO_ID, inferenceParams: null }],
    datasetMetricConfigs: [
      {
        taskType: 'QuestionAndAnswer',
        datasetName: 'Builtin.BoolQ',
        datasetS3Uri: null,
        metricNames: ['Builtin.Accuracy', 'Builtin.Robustness'],
      },
    ],
    knowledgeBase: null,
    ownResponsesName: null,
    evaluatorModelIdentifiers: [],
    customMetrics: [],
    customMetricsEvaluatorModelIdentifier: null,
    outputS3Uri: 's3://lc-bucket/results/',
    kmsKeyArn: null,
    ...overrides,
  };
}

export function createResult(overrides: Partial<EvaluationResult> = {}): EvaluationResult {
  return {
    modelIdentifier: NOVA_PRO_ID,
    taskType: 'QuestionAndAnswer',
    datasetName: 'Builtin.BoolQ',
    recordCount: 1,
    responseCount: 1,
    unreadableCount: 0,
    metrics: [
      { metricName: 'Builtin.Accuracy', average: 0.25, scoredCount: 1, unscoredMessage: null },
      {
        metricName: 'Builtin.Robustness',
        average: null,
        scoredCount: 0,
        unscoredMessage: 'No robustness is computed.',
      },
    ],
    records: [
      {
        prompt: 'Is the sky blue?',
        referenceResponse: 'yes',
        category: 'nature',
        response: 'It is.',
        scores: [
          { metricName: 'Builtin.Accuracy', score: 0.25, message: null },
          { metricName: 'Builtin.Robustness', score: null, message: 'No robustness is computed.' },
        ],
        error: null,
      },
    ],
    ...overrides,
  };
}

function foundationModel(overrides: Partial<FoundationModel>): FoundationModel {
  return {
    modelId: NOVA_PRO_ID,
    modelArn: `arn:aws:bedrock:us-east-1::foundation-model/${NOVA_PRO_ID}`,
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

export const MODEL_OPTIONS: ModelOptions = {
  models: [
    foundationModel({}),
    foundationModel({
      modelId: 'amazon.titan-image-generator-v2:0',
      modelArn: 'arn:aws:bedrock:us-east-1::foundation-model/amazon.titan-image-generator-v2:0',
      modelName: 'Titan Image Generator',
      outputModalities: ['IMAGE'],
    }),
  ],
  inferenceProfiles: [],
};

const encode = encodeURIComponent;

export const API = {
  modelOptions: '/api/bedrock/model-options',
  serviceRoles: '/api/bedrock/service-roles',
  buckets: '/api/bedrock/s3-buckets',
  projects: '/api/bedrock/data-automation/projects',
  project: (arn: string) => `/api/bedrock/data-automation/projects/${encode(arn)}`,
  blueprints: '/api/bedrock/data-automation/blueprints',
  blueprint: (arn: string) => `/api/bedrock/data-automation/blueprints/${encode(arn)}`,
  jobs: '/api/bedrock/evaluation-jobs',
  knowledgeBases: '/api/bedrock/knowledge-bases',
  modelJobs: '/api/bedrock/evaluation-jobs?applicationType=ModelEvaluation',
  ragJobs: '/api/bedrock/evaluation-jobs?applicationType=RagEvaluation',
  job: (arn: string) => `/api/bedrock/evaluation-jobs/${encode(arn)}`,
  jobTags: (arn: string) => `/api/bedrock/evaluation-jobs/${encode(arn)}/tags`,
  jobReport: (arn: string) => `/api/bedrock/evaluation-jobs/${encode(arn)}/report`,
};

export const KNOWLEDGE_BASE_ID = 'LCKB123456';

export const KNOWLEDGE_BASES_BODY = {
  knowledgeBases: [
    {
      id: KNOWLEDGE_BASE_ID,
      name: 'lc-docs',
      description: null,
      status: 'ACTIVE',
      type: 'MANAGED',
      updatedAt: null,
      createdAt: null,
      arn: null,
      dataSourceCount: 0,
      lastSyncedAt: null,
      lastSyncWarningCount: null,
    },
  ],
};

/** What every create form of an evaluation asks the API for. */
export function createEvaluationRoutes() {
  return {
    [API.modelOptions]: { body: MODEL_OPTIONS },
    [API.buckets]: { body: { buckets: [{ name: 'lc-bucket', createdAt: null }] } },
    [`POST ${API.serviceRoles}`]: {
      status: 201,
      body: {
        role: {
          name: 'lc-eval-role',
          arn: ROLE_ARN,
          servicePrincipals: ['bedrock.amazonaws.com'],
          createdAt: null,
        },
      },
    },
    [`POST ${API.jobs}`]: {
      status: 201,
      body: { evaluationJob: createJob({ status: 'InProgress' }) },
    },
    [API.job(JOB_ARN)]: { body: { evaluationJob: createJob() } },
    [API.jobReport(JOB_ARN)]: { body: { report: { results: [] } } },
  };
}

export const PAGES = {
  dataAutomation: '/bedrock/data-automation',
  projects: '/bedrock/data-automation/projects',
  project: (arn: string) => `/bedrock/data-automation/projects/${encode(arn)}`,
  blueprints: '/bedrock/data-automation/blueprints',
  blueprint: (arn: string) => `/bedrock/data-automation/blueprints/${encode(arn)}`,
  evaluations: '/bedrock/evaluations',
  evaluation: (arn: string) => `/bedrock/evaluations/${encode(arn)}`,
};
