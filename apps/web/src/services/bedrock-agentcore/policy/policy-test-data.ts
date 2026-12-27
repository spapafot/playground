import { policyApiPaths } from './policy-api';
import type { AssociatedGateway, Policy, PolicyEngine } from './policy-types';

const API_BASE = '/api';
const ACCOUNT_ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000';
const CREATED_AT = '2026-12-20T10:00:00.000Z';

export const UPDATED_AT = '2026-12-21T10:00:00.000Z';
export const ENGINE_ID = 'lc_shop-abcdefghij';
export const ENGINE_ARN = `${ACCOUNT_ARN}:policy-engine/${ENGINE_ID}`;
export const OTHER_ENGINE_ARN = `${ACCOUNT_ARN}:policy-engine/lc_other-abcdefghij`;
export const POLICY_ID = 'lc_refunds-abcdefghij';
export const STATEMENT = 'permit(principal, action, resource is AgentCore::Gateway);';

export const POLICY_API = {
  engines: API_BASE + policyApiPaths.engines,
  engine: API_BASE + policyApiPaths.engine(ENGINE_ID),
  gateways: API_BASE + policyApiPaths.gateways(ENGINE_ID),
  policies: API_BASE + policyApiPaths.policies(ENGINE_ID),
  policy: API_BASE + policyApiPaths.policy(ENGINE_ID, POLICY_ID),
};

export function createEngine(overrides: Partial<PolicyEngine> = {}): PolicyEngine {
  return {
    id: ENGINE_ID,
    arn: ENGINE_ARN,
    name: 'lc_shop',
    description: 'The shop',
    status: 'ACTIVE',
    statusReasons: [],
    encryptionKeyArn: null,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

export function createStoredPolicy(overrides: Partial<Policy> = {}): Policy {
  return {
    id: POLICY_ID,
    arn: `${ENGINE_ARN}/policy/${POLICY_ID}`,
    name: 'lc_refunds',
    policyEngineId: ENGINE_ID,
    description: 'Small refunds',
    status: 'ACTIVE',
    statusReasons: [],
    enforcementMode: 'ACTIVE',
    statement: STATEMENT,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

export function createAssociatedGateway(
  overrides: Partial<AssociatedGateway> = {},
): AssociatedGateway {
  return {
    id: 'lc-agentcore-tools-gw-abcdefghij',
    name: 'lc-agentcore-tools-gw',
    status: 'READY',
    mode: 'ENFORCE',
    ...overrides,
  };
}
