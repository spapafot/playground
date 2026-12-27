import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { API_BASE_PATH, ApiError } from '../../../api/client';
import { errorBody, getRequestBodies, mockApi } from '../../../test/test-utils';
import { useCreateCapacityProvider } from '../capacity-providers/capacity-queries';
import {
  useCreateEvaluationConfiguration,
  useUpdateEvaluationConfiguration,
} from '../evaluations/evaluations-queries';
import { useCreateHarness, useUpdateHarness } from '../harness/harness-queries';
import { useCreateMemory } from '../identity-memory/identity-memory-queries';
import { useCreateAgentRuntime, useUpdateAgentRuntime } from '../runtime/runtime-queries';
import { useCreateBrowser, useCreateGateway, useUpdateGateway } from '../tools/tools-queries';
import { saveWithRole } from './service-role';

const ROLES = `${API_BASE_PATH}/bedrock-agentcore/service-roles`;
const ROLE_NAME = 'AmazonBedrockAgentCoreRole_ab12';
const ROLE = { name: ROLE_NAME, arn: `arn:aws:iam::000000000000:role/${ROLE_NAME}` };
const role = { mode: 'new', roleName: ROLE_NAME };

/** The save of each form: only the role counts here, so the input holds nothing else. */
interface Save {
  mutateAsync: (input: never) => Promise<unknown>;
}

const FORMS: [string, () => Save, object][] = [
  ['Deploy agent', useCreateAgentRuntime, { role }],
  ['Update agent', () => useUpdateAgentRuntime('id'), { role }],
  ['Create harness', useCreateHarness, { role, skills: [] }],
  ['Edit harness', () => useUpdateHarness({ id: 'id', skills: [] }), { role }],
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
        body: { role: ROLE },
      },
      [`${ROLES}/${ROLE_NAME}/usage`]: { body: { inUse: false } },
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

  it.each(FORMS)(
    'should stay when %s is refused but another resource got it meanwhile',
    async (_form, useSave, input) => {
      // Arrange
      const fetchMock = mockApi({
        [`POST ${ROLES}`]: { status: 201, body: { role: ROLE } },
        [`${ROLES}/${ROLE_NAME}/usage`]: { body: { inUse: true } },
      });
      const { result } = renderHook(useSave, { wrapper });

      // Act
      const saving = result.current.mutateAsync(input as never);

      // Assert
      await expect(saving).rejects.toMatchObject({ code: 'NOT_MOCKED' });
      expect(getRequestBodies(fetchMock, 'DELETE', `${ROLES}/${ROLE_NAME}`)).toHaveLength(0);
    },
  );
});

describe('A role that Playground made before', () => {
  const DETAILS = { recordingS3Uri: 's3://lc-recordings/b/' };
  const NAME_TAKEN = new ApiError(409, 'ConflictException', 'The name is taken.');
  const choice = { mode: 'new', roleName: ROLE_NAME } as const;

  /** Answers the role and counts what is deleted, whatever the ID of the permissions. */
  function mockRole(
    takeBackAnswer: { status: number; body?: unknown } = { status: 204 },
    created = false,
  ) {
    const deleted: string[] = [];
    const permissionId = '11111111-1111-4111-8111-111111111111';
    vi.spyOn(crypto, 'randomUUID').mockReturnValue(permissionId);
    const fetchMock = mockApi({
      [`POST ${ROLES}`]: { status: 201, body: { role: ROLE, created } },
      [`${ROLES}/${ROLE_NAME}/usage`]: { body: { inUse: true } },
      [`DELETE ${ROLES}/${ROLE_NAME}`]: () => {
        deleted.push('role');
        return { status: 204 };
      },
      [`DELETE ${ROLES}/${ROLE_NAME}/permissions/${permissionId}`]: () => {
        deleted.push('permissions');
        return takeBackAnswer;
      },
    });
    return { deleted, fetchMock, permissionId };
  }

  afterEach(() => vi.restoreAllMocks());

  it('should lose only what a refused save added', async () => {
    const { deleted, fetchMock, permissionId } = mockRole();
    const saving = saveWithRole(choice, () => Promise.reject(NAME_TAKEN), DETAILS);
    await expect(saving).rejects.toBe(NAME_TAKEN);
    expect(getRequestBodies(fetchMock, 'POST', ROLES)).toEqual([
      { roleName: ROLE_NAME, ...DETAILS, permissionId },
    ]);
    expect(deleted).toEqual(['permissions']);
  });

  it('should lose the same when this save made it and another one uses it by now', async () => {
    const { deleted } = mockRole(undefined, true);
    const saving = saveWithRole(choice, () => Promise.reject(NAME_TAKEN), DETAILS);
    await expect(saving).rejects.toBe(NAME_TAKEN);
    expect(deleted).toEqual(['permissions']);
  });

  it('should keep the permissions of a save that may have gone through', async () => {
    const { deleted } = mockRole();
    const failure = new ApiError(500, 'InternalError', 'The browser was not read.');
    const saving = saveWithRole(choice, () => Promise.reject(failure), DETAILS);
    await expect(saving).rejects.toBe(failure);
    expect(deleted).toEqual([]);
  });

  it('should be named when the permissions could not be taken back', async () => {
    mockRole({ status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'No answer.') });
    const saving = saveWithRole(choice, () => Promise.reject(NAME_TAKEN), DETAILS);
    await expect(saving).rejects.toMatchObject({
      status: 409,
      leftover: `The service role ${ROLE_NAME} kept the permissions that it got for this save: No answer.`,
    });
  });
});
