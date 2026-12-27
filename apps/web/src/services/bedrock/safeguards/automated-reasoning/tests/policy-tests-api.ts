import { request } from '../../../../../api/client';
import type {
  PolicyTest,
  PolicyTestEdit,
  PolicyTests,
  PolicyTestSettings,
  TestRunInput,
} from './policy-tests-types';

function policyPath(policyId: string): string {
  return `/bedrock/automated-reasoning-policies/${encodeURIComponent(policyId)}`;
}

function testPath(policyId: string, testId: string): string {
  return `${policyPath(policyId)}/tests/${encodeURIComponent(testId)}`;
}

/** With the results on the given build. */
export function listPolicyTests(
  policyId: string,
  buildWorkflowId: string | undefined,
): Promise<PolicyTests> {
  const query = buildWorkflowId ? `?${new URLSearchParams({ buildWorkflowId })}` : '';
  return request<PolicyTests>(`${policyPath(policyId)}/tests${query}`);
}

export async function getPolicyTest(policyId: string, testId: string): Promise<PolicyTest> {
  return (await request<{ test: PolicyTest }>(testPath(policyId, testId))).test;
}

export async function createPolicyTest(
  policyId: string,
  settings: PolicyTestSettings,
): Promise<PolicyTest> {
  const response = await request<{ test: PolicyTest }>(`${policyPath(policyId)}/tests`, {
    method: 'POST',
    body: settings,
  });
  return response.test;
}

export function updatePolicyTest(
  policyId: string,
  testId: string,
  edit: PolicyTestEdit,
): Promise<void> {
  return request<void>(testPath(policyId, testId), { method: 'PUT', body: edit });
}

/** Bedrock refuses the delete of a test that changed after `updatedAt`. */
export function deletePolicyTest(
  policyId: string,
  test: Pick<PolicyTest, 'id' | 'updatedAt'>,
): Promise<void> {
  const query = new URLSearchParams({ updatedAt: test.updatedAt ?? '' });
  return request<void>(`${testPath(policyId, test.id)}?${query}`, { method: 'DELETE' });
}

export function runPolicyTests(policyId: string, input: TestRunInput): Promise<void> {
  return request<void>(`${policyPath(policyId)}/test-runs`, { method: 'POST', body: input });
}
