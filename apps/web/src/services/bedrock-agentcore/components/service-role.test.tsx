import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { API_BASE_PATH } from '../../../api/client';
import { getRequestBodies, mockApi } from '../../../test/test-utils';
import { useCreateCapacityProvider } from '../capacity-providers/capacity-queries';
import {
  useCreateEvaluationConfiguration,
  useUpdateEvaluationConfiguration,
} from '../evaluations/evaluations-queries';
import { useCreateHarness, useUpdateHarness } from '../harness/harness-queries';
import { useCreateMemory } from '../identity-memory/identity-memory-queries';
import { useCreateAgentRuntime, useUpdateAgentRuntime } from '../runtime/runtime-queries';
import { useCreateBrowser, useCreateGateway, useUpdateGateway } from '../tools/tools-queries';

const ROLES = `${API_BASE_PATH}/bedrock-agentcore/service-roles`;
const ROLE_NAME = 'AmazonBedrockAgentCoreRole_ab12';
const role = { mode: 'new', roleName: ROLE_NAME };

/** The save of each form: only the role counts here, so the input holds nothing else. */
interface Save {
  mutateAsync: (input: never) => Promise<unknown>;
}

const FORMS: [string, () => Save, object][] = [
  ['Deploy agent', useCreateAgentRuntime, { role }],
  ['Update agent', () => useUpdateAgentRuntime('id'), { role }],
  ['Create harness', useCreateHarness, { role }],
  ['Edit harness', () => useUpdateHarness('id'), { role }],
  ['Create gateway', useCreateGateway, { role }],
  ['Edit gateway', () => useUpdateGateway('id'), { role }],
  ['Create browser', useCreateBrowser, { role }],
  ['Create memory', useCreateMemory, { role }],
  ['Create capacity provider', useCreateCapacityProvider, { role }],
  ['Create evaluation configuration', useCreateEvaluationConfiguration, { role }],
  [
    'Edit evaluation configuration',
    useUpdateEvaluationConfiguration,
    { id: 'id', input: { role } },
  ],
];

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
}

describe('A new service role', () => {
  it.each(FORMS)('should be deleted again when %s is refused', async (_form, useSave, input) => {
    // Arrange: every other route answers 404, which refuses the save
    const fetchMock = mockApi({
      [`POST ${ROLES}`]: {
        status: 201,
        body: { role: { name: ROLE_NAME, arn: `arn:aws:iam::000000000000:role/${ROLE_NAME}` } },
      },
      [`DELETE ${ROLES}/${ROLE_NAME}`]: { status: 204 },
    });
    const { result } = renderHook(useSave, { wrapper });

    // Act
    const saving = result.current.mutateAsync(input as never);

    // Assert
    await expect(saving).rejects.toMatchObject({ code: 'NOT_MOCKED' });
    expect(getRequestBodies(fetchMock, 'POST', ROLES)).toEqual([{ roleName: ROLE_NAME }]);
    expect(getRequestBodies(fetchMock, 'DELETE', `${ROLES}/${ROLE_NAME}`)).toHaveLength(1);
  });
});
