import { describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import { errorBody, getRequestBodies, mockApi } from '../test/test-utils';
import { RoleLeftBehindError, saveWithServiceRole } from './save-with-service-role';

const SERVICE_ID = 'bedrock';
const ROLES_API = `/api/${SERVICE_ID}/service-roles`;
const ROLE_API = `${ROLES_API}/lc-role`;
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-role';
const NEW_ROLE = { mode: 'new', roleName: 'lc-role' } as const;
const REFUSAL = new ApiError(409, 'ConflictException', 'The name is in use.');

function mockRoles(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`POST ${ROLES_API}`]: { status: 201, body: { role: { name: 'lc-role', arn: ROLE_ARN } } },
    [`DELETE ${ROLE_API}`]: { status: 204 },
    ...routes,
  });
}

describe('saveWithServiceRole', () => {
  it('should save with the new role and keep it', async () => {
    // Arrange
    const fetchMock = mockRoles();
    const save = vi.fn().mockResolvedValue('job');

    // Act
    const result = await saveWithServiceRole(NEW_ROLE, SERVICE_ID, save);

    // Assert
    expect(result).toBe('job');
    expect(save).toHaveBeenCalledWith(ROLE_ARN);
    expect(getRequestBodies(fetchMock, 'DELETE', ROLE_API)).toHaveLength(0);
  });

  it('should delete the new role when the save is refused', async () => {
    // Arrange
    const fetchMock = mockRoles();

    // Act
    const saving = saveWithServiceRole(NEW_ROLE, SERVICE_ID, () => Promise.reject(REFUSAL));

    // Assert
    await expect(saving).rejects.toBe(REFUSAL);
    expect(getRequestBodies(fetchMock, 'DELETE', ROLE_API)).toHaveLength(1);
  });

  it('should delete the new role when the emulator does not support the save', async () => {
    // Arrange
    const fetchMock = mockRoles();
    const unsupported = new ApiError(501, 'UNSUPPORTED', 'Not supported.');

    // Act
    const saving = saveWithServiceRole(NEW_ROLE, SERVICE_ID, () => Promise.reject(unsupported));

    // Assert
    await expect(saving).rejects.toBe(unsupported);
    expect(getRequestBodies(fetchMock, 'DELETE', ROLE_API)).toHaveLength(1);
  });

  it.each([
    ['the connection broke off', new ApiError(0, 'NETWORK_ERROR', 'No connection.')],
    ['the server failed', new ApiError(500, 'InternalError', 'The job was not read.')],
    ['the emulator was not reachable', new ApiError(503, 'EMULATOR_UNREACHABLE', 'No answer.')],
  ])('should keep the new role and say so when %s', async (_reason, failure) => {
    // Arrange
    const fetchMock = mockRoles();

    // Act
    const saving = saveWithServiceRole(NEW_ROLE, SERVICE_ID, () => Promise.reject(failure));

    // Assert
    await expect(saving).rejects.toMatchObject({
      status: failure.status,
      leftover:
        'The new service role lc-role was kept, because the save may have gone through. If nothing uses the role, delete it in IAM.',
    });
    expect(getRequestBodies(fetchMock, 'DELETE', ROLE_API)).toHaveLength(0);
  });

  it('should name the role that could not be deleted again', async () => {
    // Arrange
    mockRoles({
      [`DELETE ${ROLE_API}`]: { status: 400, body: errorBody('DeleteConflict', 'It is attached.') },
    });

    // Act
    const saving = saveWithServiceRole(NEW_ROLE, SERVICE_ID, () => Promise.reject(REFUSAL));

    // Assert
    await expect(saving).rejects.toThrow(RoleLeftBehindError);
    await expect(saving).rejects.toMatchObject({
      status: 409,
      code: 'ConflictException',
      message:
        'The name is in use. The new service role lc-role could not be deleted again: It is attached.',
    });
  });

  it('should keep a role that the failed save already stored', async () => {
    // Arrange
    const fetchMock = mockRoles();

    // Act
    const saving = saveWithServiceRole(NEW_ROLE, SERVICE_ID, () => Promise.reject(REFUSAL), {
      isRoleInUse: (roleArn) => Promise.resolve(roleArn === ROLE_ARN),
    });

    // Assert
    await expect(saving).rejects.toBe(REFUSAL);
    expect(getRequestBodies(fetchMock, 'DELETE', ROLE_API)).toHaveLength(0);
  });

  it('should keep a role that was there before', async () => {
    // Arrange
    const fetchMock = mockRoles({
      [`POST ${ROLES_API}`]: {
        status: 201,
        body: { role: { name: 'lc-role', arn: ROLE_ARN }, created: false },
      },
    });

    // Act
    const saving = saveWithServiceRole(NEW_ROLE, SERVICE_ID, () => Promise.reject(REFUSAL));

    // Assert
    await expect(saving).rejects.toBe(REFUSAL);
    expect(getRequestBodies(fetchMock, 'DELETE', ROLE_API)).toHaveLength(0);
  });

  it('should send the details of the role', async () => {
    // Arrange
    const fetchMock = mockRoles();

    // Act
    await saveWithServiceRole(NEW_ROLE, SERVICE_ID, () => Promise.resolve(), {
      details: { recordingS3Uri: 's3://lc-bucket/', skillS3Uris: ['s3://lc-skills/sum/'] },
    });

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', ROLES_API)).toEqual([
      {
        roleName: 'lc-role',
        recordingS3Uri: 's3://lc-bucket/',
        skillS3Uris: ['s3://lc-skills/sum/'],
      },
    ]);
  });

  it('should never delete a role that the user chose', async () => {
    // Arrange
    const fetchMock = mockRoles();
    const choice = { mode: 'existing', roleArn: ROLE_ARN } as const;

    // Act
    const saving = saveWithServiceRole(choice, SERVICE_ID, () => Promise.reject(REFUSAL));

    // Assert
    await expect(saving).rejects.toBe(REFUSAL);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should not save when the role is refused', async () => {
    // Arrange
    const fetchMock = mockRoles({
      [`POST ${ROLES_API}`]: { status: 409, body: errorBody('EntityAlreadyExists', 'It exists.') },
    });
    const save = vi.fn();

    // Act
    const saving = saveWithServiceRole(NEW_ROLE, SERVICE_ID, save);

    // Assert
    await expect(saving).rejects.toThrow(/^Failed to create the service role: It exists\.$/);
    expect(save).not.toHaveBeenCalled();
    expect(getRequestBodies(fetchMock, 'DELETE', ROLE_API)).toHaveLength(0);
  });

  it('should say that the role may exist when the answer to its request is lost', async () => {
    // Arrange
    mockRoles({
      [`POST ${ROLES_API}`]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'No answer.') },
    });
    const save = vi.fn();

    // Act
    const saving = saveWithServiceRole(NEW_ROLE, SERVICE_ID, save);

    // Assert
    await expect(saving).rejects.toMatchObject({
      status: 503,
      message:
        'Failed to create the service role: No answer. The role lc-role may exist all the same. Save again to use it, or choose it as an existing role if its name is taken.',
    });
    expect(save).not.toHaveBeenCalled();
  });
});
