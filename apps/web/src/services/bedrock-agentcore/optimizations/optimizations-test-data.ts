import { evaluationApiPaths } from '../evaluations/evaluations-api';
import { toolsApiPaths } from '../tools/tools-api';
import { optimizationsApiPaths } from './optimizations-api';
import type { AbTest } from './optimizations-types';

const API_BASE = '/api';
const ACCOUNT_ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000';
const CREATED_AT = '2026-12-20T10:00:00.000Z';

export const AB_TEST_ID = 'lc_prompt-abcdefghij';
export const AB_TEST_NAME = 'lc_prompt';
export const GATEWAY_ID = 'lc-shop-abcdefghij';
export const GATEWAY_NAME = 'lc-shop';
export const BUNDLE_ID = 'lc_bundle-abcdefghij';
export const BUNDLE_ARN = `${ACCOUNT_ARN}:configuration-bundle/${BUNDLE_ID}`;
export const VERSION_ID = '5b8e11bf-7fa3-4714-9ff2-da4724d77ae4';
export const OLD_VERSION_ID = '1c0f4d2e-0f57-4b0c-8a53-2f3d5f1f7a10';
export const EVALUATION_ID = 'lc_live-abcdefghij';
export const EVALUATION_ARN = `${ACCOUNT_ARN}:online-evaluation-config/${EVALUATION_ID}`;
const OTHER_EVALUATION_ID = 'lc_other-abcdefghij';
export const OTHER_EVALUATION_ARN = `${ACCOUNT_ARN}:online-evaluation-config/${OTHER_EVALUATION_ID}`;
export const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-optimizations';

export const OPTIMIZATIONS_API = {
  abTests: API_BASE + optimizationsApiPaths.abTests,
  abTest: API_BASE + optimizationsApiPaths.abTest(AB_TEST_ID),
};

export function createAbTest(overrides: Partial<AbTest> = {}): AbTest {
  return {
    id: AB_TEST_ID,
    arn: `${ACCOUNT_ARN}:ab-test/${AB_TEST_ID}`,
    name: AB_TEST_NAME,
    description: 'A shorter prompt',
    status: 'ACTIVE',
    executionStatus: 'NOT_STARTED',
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    gatewayId: GATEWAY_ID,
    variants: {
      control: { type: 'TARGET', targetName: 'stable' },
      treatment: { type: 'TARGET', targetName: 'next' },
      treatmentPercentage: 20,
    },
    targetPath: '/shop',
    evaluation: { sharedArn: EVALUATION_ARN, controlArn: null, treatmentArn: null },
    roleArn: ROLE_ARN,
    startedAt: null,
    stoppedAt: null,
    ...overrides,
  };
}

const target = (id: string, name: string) => ({
  id,
  name,
  description: null,
  status: 'READY',
  targetType: 'LAMBDA',
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
  lastSynchronizedAt: null,
});

/** What the fields of the form offer. */
export const FORM_ROUTES = {
  [API_BASE + toolsApiPaths.gateways]: {
    body: { gateways: [{ id: GATEWAY_ID, name: GATEWAY_NAME, status: 'READY' }] },
  },
  [API_BASE + toolsApiPaths.targets(GATEWAY_ID)]: {
    body: { targets: [target('target0001', 'stable'), target('target0002', 'next')] },
  },
  [API_BASE + toolsApiPaths.bundles]: {
    body: { configurationBundles: [{ id: BUNDLE_ID, arn: BUNDLE_ARN, name: 'lc_bundle' }] },
  },
  [API_BASE + toolsApiPaths.bundleVersions(BUNDLE_ID)]: {
    // As the service lists them: the oldest first
    body: {
      versions: [
        {
          versionId: OLD_VERSION_ID,
          versionCreatedAt: '2026-12-19T10:00:00.000Z',
          lineage: { branchName: 'mainline', commitMessage: null },
        },
        {
          versionId: VERSION_ID,
          versionCreatedAt: CREATED_AT,
          lineage: { branchName: 'mainline', commitMessage: 'Shorter' },
        },
      ],
    },
  },
  [API_BASE + evaluationApiPaths.configurations]: {
    body: {
      evaluationConfigurations: [
        { id: EVALUATION_ID, arn: EVALUATION_ARN, name: 'lc_live', isEnabled: true },
        { id: OTHER_EVALUATION_ID, arn: OTHER_EVALUATION_ARN, name: 'lc_other', isEnabled: true },
        {
          id: 'lc_paused-abcdefghij',
          arn: `${ACCOUNT_ARN}:online-evaluation-config/lc_paused-abcdefghij`,
          name: 'lc_paused',
          isEnabled: false,
        },
      ],
    },
  },
  [API_BASE + evaluationApiPaths.configuration(EVALUATION_ID)]: {
    body: { evaluationConfiguration: { evaluatorIds: ['Builtin.Correctness'] } },
  },
  [API_BASE + evaluationApiPaths.configuration(OTHER_EVALUATION_ID)]: {
    body: { evaluationConfiguration: { evaluatorIds: [] } },
  },
  [API_BASE + evaluationApiPaths.evaluators]: { body: { evaluators: [] } },
  '/api/bedrock-agentcore/service-roles': {
    body: {
      roles: [
        {
          name: 'lc-optimizations',
          arn: ROLE_ARN,
          servicePrincipals: ['bedrock-agentcore.amazonaws.com'],
          createdAt: null,
        },
      ],
    },
  },
};
