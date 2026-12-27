import { evaluationApiPaths } from './evaluations-api';
import type {
  EvaluationConfiguration,
  Evaluator,
  EvaluatorSummary,
  Judge,
} from './evaluations-types';

const API_BASE = '/api';
const ACCOUNT_ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000';
const CREATED_AT = '2026-12-20T10:00:00.000Z';

export const EVALUATOR_ID = 'lc_tone-abcdefghij';
export const EVALUATOR_NAME = 'lc_tone';
export const CONFIGURATION_ID = 'lc_live-abcdefghij';
export const CONFIGURATION_NAME = 'lc_live';
export const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-evaluations';
export const UPDATED_AT = '2026-12-21T10:00:00.000Z';
export const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-judge';

export const EVALUATIONS_API = {
  evaluators: API_BASE + evaluationApiPaths.evaluators,
  evaluator: API_BASE + evaluationApiPaths.evaluator(EVALUATOR_ID),
  configurations: API_BASE + evaluationApiPaths.configurations,
  configuration: API_BASE + evaluationApiPaths.configuration(CONFIGURATION_ID),
};

export function createJudge(overrides: Partial<Judge> = {}): Judge {
  return {
    instructions: 'Judge {assistant_turn}',
    modelId: 'amazon.nova-lite-v1:0',
    maxTokens: 100,
    temperature: 0.5,
    topP: null,
    ratingScale: {
      type: 'NUMERICAL',
      levels: [
        { label: 'Bad', definition: 'Rude', value: 0 },
        { label: 'Good', definition: 'Polite', value: 1 },
      ],
    },
    otherSettings: [],
    ...overrides,
  };
}

export function createEvaluator(overrides: Partial<Evaluator> = {}): Evaluator {
  return {
    id: EVALUATOR_ID,
    arn: `${ACCOUNT_ARN}:evaluator/${EVALUATOR_ID}`,
    name: EVALUATOR_NAME,
    type: 'Custom',
    description: 'Is the tone right?',
    level: 'TRACE',
    status: 'ACTIVE',
    isLocked: false,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    judge: createJudge(),
    lambda: null,
    ...overrides,
  };
}

export function createBuiltInEvaluator(name: string): EvaluatorSummary {
  return {
    id: name,
    arn: `arn:aws:bedrock-agentcore:::evaluator/${name}`,
    name,
    type: 'Builtin',
    description: null,
    level: 'TRACE',
    status: 'ACTIVE',
    isLocked: true,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  };
}

export function createConfiguration(
  overrides: Partial<EvaluationConfiguration> = {},
): EvaluationConfiguration {
  return {
    id: CONFIGURATION_ID,
    arn: `${ACCOUNT_ARN}:online-evaluation-config/${CONFIGURATION_ID}`,
    name: CONFIGURATION_NAME,
    description: 'Watches the shop',
    status: 'ACTIVE',
    isEnabled: true,
    failureReason: null,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    serviceNames: ['shop.DEFAULT'],
    logGroupNames: ['/aws/shop'],
    logGroupNamePrefixes: [],
    evaluatorIds: ['Builtin.Correctness'],
    samplingPercentage: 10,
    sessionTimeoutMinutes: 30,
    filters: [{ key: 'tokens', operator: 'GreaterThan', value: 100 }],
    roleArn: ROLE_ARN,
    outputLogGroupName: '/aws/results',
    otherSettings: [],
    ...overrides,
  };
}
