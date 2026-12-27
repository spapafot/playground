import { request } from '../../../api/client';
import { AGENTCORE_API_PATH } from '../agentcore-api';
import type {
  AbTest,
  AbTestSummary,
  CreateAbTestInput,
  UpdateAbTestInput,
} from './optimizations-types';

/** The API paths of this area, also used by the page tests. */
export const optimizationsApiPaths = {
  abTests: `${AGENTCORE_API_PATH}/ab-tests`,
  abTest: (id: string) => `${AGENTCORE_API_PATH}/ab-tests/${encodeURIComponent(id)}`,
};

interface AbTestAnswer {
  abTest: AbTest;
}

export async function listAbTests(): Promise<AbTestSummary[]> {
  return (await request<{ abTests: AbTestSummary[] }>(optimizationsApiPaths.abTests)).abTests;
}

export async function getAbTest(id: string): Promise<AbTest> {
  return (await request<AbTestAnswer>(optimizationsApiPaths.abTest(id))).abTest;
}

export async function createAbTest(input: CreateAbTestInput): Promise<AbTest> {
  const options = { method: 'POST', body: input } as const;
  return (await request<AbTestAnswer>(optimizationsApiPaths.abTests, options)).abTest;
}

export async function updateAbTest(id: string, input: UpdateAbTestInput): Promise<AbTest> {
  const options = { method: 'PATCH', body: input } as const;
  return (await request<AbTestAnswer>(optimizationsApiPaths.abTest(id), options)).abTest;
}

export function deleteAbTest(id: string): Promise<void> {
  return request<void>(optimizationsApiPaths.abTest(id), { method: 'DELETE' });
}
