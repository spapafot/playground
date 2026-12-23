import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';

const app = liveApp();
const TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' },
  ],
});
const LOGS_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [{ Effect: 'Allow', Action: 'logs:*', Resource: '*' }],
});
const createdRoles: string[] = [];

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/iam${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

afterAll(async () => {
  for (const roleName of createdRoles) await send(`/roles/${roleName}`, 'DELETE');
});

describeLive('IAM create role with an inline policy (live emulator)', () => {
  it('should embed the inline policy in the new role', async () => {
    // Arrange
    const roleName = uniqueName('lc-iam-inline-role');
    createdRoles.push(roleName);

    // Act
    const response = await send('/roles', 'POST', {
      roleName,
      trustPolicy: TRUST_POLICY,
      inlinePolicy: { policyName: 'logs-access', document: LOGS_POLICY },
    });

    // Assert
    expect(response.status).toBe(201);
    const policyResponse = await send(`/roles/${roleName}/inline-policies/logs-access`);
    expect(policyResponse.status).toBe(200);
  });

  it('should leave no role behind when the inline policy is refused', async () => {
    // Arrange
    const roleName = uniqueName('lc-iam-inline-role');
    createdRoles.push(roleName);

    // Act
    const response = await send('/roles', 'POST', {
      roleName,
      trustPolicy: TRUST_POLICY,
      inlinePolicy: {
        policyName: 'broken',
        document: JSON.stringify({ Version: '2012-10-17', Statement: [{ Effect: 'Maybe' }] }),
      },
    });

    // Assert
    expect(response.status).toBe(400);
    expect((await send(`/roles/${roleName}`)).status).toBe(404);
  });
});

describeLive('IAM role for EC2 (live emulator)', () => {
  const EC2_TRUST_POLICY = TRUST_POLICY.replace('lambda.', 'ec2.');

  async function profileArnsInEc2(): Promise<string[]> {
    const response = await app.request('/api/ec2/instances/instance-profiles');
    const body = (await response.json()) as { instanceProfiles: { arn: string }[] };
    return body.instanceProfiles.map((profile) => profile.arn);
  }

  it('should make an instance profile with the role and delete both together', async () => {
    // Arrange
    const roleName = uniqueName('lc-iam-ec2-role');
    createdRoles.push(roleName);

    // Act
    const created = await send('/roles', 'POST', { roleName, trustPolicy: EC2_TRUST_POLICY });
    const detail = (await (await send(`/roles/${roleName}`)).json()) as {
      role: { instanceProfileArns: string[] };
    };
    const [profileArn = ''] = detail.role.instanceProfileArns;
    const offered = await profileArnsInEc2();
    const deleted = await send(`/roles/${roleName}`, 'DELETE');

    // Assert
    expect(created.status).toBe(201);
    expect(profileArn).toMatch(new RegExp(`:instance-profile/${roleName}$`));
    expect(offered).toContain(profileArn);
    expect(deleted.status).toBe(204);
    expect(await profileArnsInEc2()).not.toContain(profileArn);
  });
});
