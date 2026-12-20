import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { AttachedPolicy } from '../iam-mappers.js';
import type { ProtectedEntities } from './protected-entities-service.js';

const app = liveApp();
const SIGNING_USER = 'emulator';
const SERVICE_LINKED_ROLE = 'AWSServiceRoleForSupport';
const READ_ONLY_ARN = 'arn:aws:iam::aws:policy/ReadOnlyAccess';
const DENY_ALL = JSON.stringify({
  Version: '2012-10-17',
  Statement: [{ Effect: 'Deny', Action: '*', Resource: '*' }],
});
const PROTECTED_USER_MESSAGE =
  "Playground signs its requests as this user, so it can't change its permissions.";
const createdGroups: string[] = [];

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/iam${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function errorOf(response: Response): Promise<{ status: number; message: string }> {
  const body = (await response.json()) as { error: { message: string } };
  return { status: response.status, message: body.error.message };
}

describeLive('IAM identity Playground signs with, against the emulator', () => {
  afterAll(async () => {
    for (const groupName of createdGroups) await send(`/groups/${groupName}`, 'DELETE');
  });

  it('should name the emulator user as the signing identity', async () => {
    // Act
    const response = await send('/protected-entities');

    // Assert
    expect(response.status).toBe(200);
    const { protectedEntities } = (await response.json()) as {
      protectedEntities: ProtectedEntities;
    };
    expect(protectedEntities.userName).toBe(SIGNING_USER);
  });

  it('should refuse a Deny inline policy and a boundary on the signing user', async () => {
    // Act
    const inline = await send(`/users/${SIGNING_USER}/inline-policies/lc-iam-deny`, 'PUT', {
      document: DENY_ALL,
    });
    const boundary = await send(`/users/${SIGNING_USER}/permissions-boundary`, 'PUT', {
      policyArn: READ_ONLY_ARN,
    });

    // Assert
    expect(await errorOf(inline)).toEqual({ status: 409, message: PROTECTED_USER_MESSAGE });
    expect(await errorOf(boundary)).toEqual({ status: 409, message: PROTECTED_USER_MESSAGE });
    const policies = await send(`/users/${SIGNING_USER}/policies`);
    const attached = ((await policies.json()) as { policies: AttachedPolicy[] }).policies;
    expect(attached.some((policy) => policy.policyName === 'lc-iam-deny')).toBe(false);
  });

  it('should refuse to create a group with the signing user in it, leaving no group', async () => {
    // Arrange
    const groupName = uniqueName('lc-iam-deny');
    createdGroups.push(groupName);

    // Act
    const response = await send('/groups', 'POST', {
      groupName,
      userNames: [SIGNING_USER],
      policyArns: [],
    });

    // Assert
    expect(response.status).toBe(409);
    expect((await send(`/groups/${groupName}`)).status).toBe(404);
  });

  it('should refuse to change a service-linked role with AWS reason', async () => {
    // Act
    const response = await send(`/roles/${SERVICE_LINKED_ROLE}/policies`, 'POST', {
      policyArns: [READ_ONLY_ARN],
    });

    // Assert
    expect(await errorOf(response)).toEqual({
      status: 409,
      message: `Cannot perform the operation on the protected role '${SERVICE_LINKED_ROLE}' - this role is only modifiable by AWS`,
    });
  });
});
