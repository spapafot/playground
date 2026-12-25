import { request } from '../../../api/client';
import { AGENTCORE_API_PATH } from '../agentcore-api';
import { pathSegment } from '../agentcore-paths';
import type {
  AttachedAgentVersion,
  CapacityProvider,
  CapacityProviderSummary,
  CreateCapacityProviderInput,
  UpdateCapacityProviderInput,
} from './capacity-types';

const PROVIDERS = `${AGENTCORE_API_PATH}/capacity-providers`;

/** The API paths of this area, also used by the page tests. */
export const capacityApiPaths = {
  providers: PROVIDERS,
  provider: (id: string) => `${PROVIDERS}/${pathSegment(id)}`,
  agentVersions: (id: string) => `${PROVIDERS}/${pathSegment(id)}/agent-versions`,
};

interface ProviderAnswer {
  capacityProvider: CapacityProvider;
}

export async function listCapacityProviders(): Promise<CapacityProviderSummary[]> {
  const answer = await request<{ capacityProviders: CapacityProviderSummary[] }>(PROVIDERS);
  return answer.capacityProviders;
}

export async function getCapacityProvider(id: string): Promise<CapacityProvider> {
  return (await request<ProviderAnswer>(capacityApiPaths.provider(id))).capacityProvider;
}

export async function createCapacityProvider(
  input: CreateCapacityProviderInput,
): Promise<CapacityProviderSummary> {
  const options = { method: 'POST', body: input } as const;
  const answer = await request<{ capacityProvider: CapacityProviderSummary }>(PROVIDERS, options);
  return answer.capacityProvider;
}

export async function updateCapacityProvider(
  id: string,
  input: UpdateCapacityProviderInput,
): Promise<CapacityProvider> {
  const options = { method: 'PATCH', body: input } as const;
  return (await request<ProviderAnswer>(capacityApiPaths.provider(id), options)).capacityProvider;
}

export function deleteCapacityProvider(id: string): Promise<void> {
  return request<void>(capacityApiPaths.provider(id), { method: 'DELETE' });
}

export async function listAttachedAgentVersions(id: string): Promise<AttachedAgentVersion[]> {
  const path = capacityApiPaths.agentVersions(id);
  return (await request<{ agentVersions: AttachedAgentVersion[] }>(path)).agentVersions;
}
