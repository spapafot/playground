import { request } from '../../../api/client';
import { AGENTCORE_API_PATH } from '../agentcore-api';
import type {
  CreateHarnessInput,
  Harness,
  HarnessAnswer,
  HarnessMessageInput,
  HarnessSummary,
  UpdateHarnessInput,
} from './harness-types';

const HARNESSES_PATH = `${AGENTCORE_API_PATH}/harnesses`;

function harnessPath(id: string): string {
  return `${HARNESSES_PATH}/${encodeURIComponent(id)}`;
}

export async function listHarnesses(): Promise<HarnessSummary[]> {
  return (await request<{ harnesses: HarnessSummary[] }>(HARNESSES_PATH)).harnesses;
}

export async function getHarness(id: string): Promise<Harness> {
  return (await request<{ harness: Harness }>(harnessPath(id))).harness;
}

export async function createHarness(input: CreateHarnessInput): Promise<Harness> {
  return (await request<{ harness: Harness }>(HARNESSES_PATH, { method: 'POST', body: input }))
    .harness;
}

export async function updateHarness(id: string, input: UpdateHarnessInput): Promise<Harness> {
  return (await request<{ harness: Harness }>(harnessPath(id), { method: 'PATCH', body: input }))
    .harness;
}

export function deleteHarness(id: string, withManagedMemory: boolean): Promise<void> {
  const query = withManagedMemory ? '?withManagedMemory=true' : '';
  return request<void>(`${harnessPath(id)}${query}`, { method: 'DELETE' });
}

export async function sendHarnessMessage(
  id: string,
  message: HarnessMessageInput,
): Promise<HarnessAnswer> {
  const body = await request<{ answer: HarnessAnswer }>(`${harnessPath(id)}/invocations`, {
    method: 'POST',
    body: message,
  });
  return body.answer;
}

export function endHarnessSession(id: string, sessionId: string): Promise<void> {
  return request<void>(`${harnessPath(id)}/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  });
}
