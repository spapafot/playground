import { request } from '../../../api/client';
import { AGENTCORE_API_PATH } from '../agentcore-api';
import { pathSegment } from '../agentcore-paths';
import type {
  AssociatedGateway,
  CreatePolicyEngineInput,
  CreatePolicyInput,
  Policy,
  PolicyEngine,
  UpdatePolicyEngineInput,
  UpdatePolicyInput,
} from './policy-types';

const ENGINES = `${AGENTCORE_API_PATH}/policy-engines`;

/** The API paths of this area, also used by the page tests. */
export const policyApiPaths = {
  engines: ENGINES,
  engine: (id: string) => `${ENGINES}/${pathSegment(id)}`,
  gateways: (engineId: string) => `${ENGINES}/${pathSegment(engineId)}/gateways`,
  policies: (engineId: string) => `${ENGINES}/${pathSegment(engineId)}/policies`,
  policy: (engineId: string, policyId: string) =>
    `${ENGINES}/${pathSegment(engineId)}/policies/${pathSegment(policyId)}`,
};

interface EngineAnswer {
  policyEngine: PolicyEngine;
}

interface PolicyAnswer {
  policy: Policy;
}

export async function listPolicyEngines(): Promise<PolicyEngine[]> {
  return (await request<{ policyEngines: PolicyEngine[] }>(policyApiPaths.engines)).policyEngines;
}

export async function getPolicyEngine(id: string): Promise<PolicyEngine> {
  return (await request<EngineAnswer>(policyApiPaths.engine(id))).policyEngine;
}

export async function createPolicyEngine(input: CreatePolicyEngineInput): Promise<PolicyEngine> {
  const options = { method: 'POST', body: input } as const;
  return (await request<EngineAnswer>(policyApiPaths.engines, options)).policyEngine;
}

export async function updatePolicyEngine(
  id: string,
  input: UpdatePolicyEngineInput,
): Promise<PolicyEngine> {
  const options = { method: 'PATCH', body: input } as const;
  return (await request<EngineAnswer>(policyApiPaths.engine(id), options)).policyEngine;
}

export function deletePolicyEngine(id: string): Promise<void> {
  return request<void>(policyApiPaths.engine(id), { method: 'DELETE' });
}

export async function listAssociatedGateways(engineId: string): Promise<AssociatedGateway[]> {
  return (await request<{ gateways: AssociatedGateway[] }>(policyApiPaths.gateways(engineId)))
    .gateways;
}

export async function listPolicies(engineId: string): Promise<Policy[]> {
  return (await request<{ policies: Policy[] }>(policyApiPaths.policies(engineId))).policies;
}

export async function getPolicy(engineId: string, policyId: string): Promise<Policy> {
  return (await request<PolicyAnswer>(policyApiPaths.policy(engineId, policyId))).policy;
}

export async function createPolicy(engineId: string, input: CreatePolicyInput): Promise<Policy> {
  const options = { method: 'POST', body: input } as const;
  return (await request<PolicyAnswer>(policyApiPaths.policies(engineId), options)).policy;
}

export async function updatePolicy(
  engineId: string,
  policyId: string,
  input: UpdatePolicyInput,
): Promise<Policy> {
  const options = { method: 'PATCH', body: input } as const;
  return (await request<PolicyAnswer>(policyApiPaths.policy(engineId, policyId), options)).policy;
}

export function deletePolicy(engineId: string, policyId: string): Promise<void> {
  return request<void>(policyApiPaths.policy(engineId, policyId), { method: 'DELETE' });
}
