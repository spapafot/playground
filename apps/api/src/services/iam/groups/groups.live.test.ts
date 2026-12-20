import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { GroupSummary } from '../iam-mappers.js';

const app = liveApp();
const READ_ONLY_ARN = 'arn:aws:iam::aws:policy/ReadOnlyAccess';
const createdGroups: string[] = [];
const createdUsers: string[] = [];

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/iam${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function createGroup(body: Record<string, unknown> = {}): Promise<string> {
  const groupName = uniqueName('lc-iam-group');
  const response = await send('/groups', 'POST', { groupName, ...body });
  expect(response.status).toBe(201);
  createdGroups.push(groupName);
  return groupName;
}

afterAll(async () => {
  for (const groupName of createdGroups) await send(`/groups/${groupName}`, 'DELETE');
  for (const userName of createdUsers) await send(`/users/${userName}`, 'DELETE');
});

describeLive('IAM user group summary (live emulator)', () => {
  it('should rename a group and keep its members and policies', async () => {
    // Arrange
    const userName = uniqueName('lc-iam-member');
    await send('/users', 'POST', { userName });
    createdUsers.push(userName);
    const groupName = await createGroup({ userNames: [userName], policyArns: [READ_ONLY_ARN] });
    const newGroupName = uniqueName('lc-iam-renamed');
    createdGroups.push(newGroupName);

    // Act
    const response = await send(`/groups/${groupName}`, 'PATCH', { newGroupName });

    // Assert
    expect(response.status).toBe(204);
    expect((await send(`/groups/${groupName}`)).status).toBe(404);
    const renamed = await send(`/groups/${newGroupName}`);
    expect(renamed.status).toBe(200);
    const { group } = (await renamed.json()) as { group: GroupSummary };
    expect(group.userNames).toEqual([userName]);
    expect(group.attachedPolicies.map((policy) => policy.policyArn)).toEqual([READ_ONLY_ARN]);
  });

  it('should refuse a name another group has', async () => {
    // Arrange
    const groupName = await createGroup();
    const otherGroupName = await createGroup();

    // Act
    const response = await send(`/groups/${groupName}`, 'PATCH', { newGroupName: otherGroupName });

    // Assert
    expect(response.status).toBe(409);
  });
});
