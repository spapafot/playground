import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { S3TableIntegration } from './s3-table-integrations-service.js';

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const BASE_PATH = '/api/cloudwatch/telemetry/s3-table-integrations';
const KMS_KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/1234abcd-12ab-34cd-56ef-1234567890ab';

const app = liveApp();
const createdArns: string[] = [];
const createdRoleNames: string[] = [];

function post(body: unknown) {
  return app.request(BASE_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function integrationPath(arn: string): string {
  return `${BASE_PATH}/${encodeURIComponent(arn)}`;
}

afterAll(async () => {
  for (const arn of createdArns) {
    await app.request(integrationPath(arn), { method: 'DELETE' });
  }
  for (const name of createdRoleNames) {
    await app.request(`/api/iam/roles/${name}`, { method: 'DELETE' });
  }
});

describeLive('CloudWatch S3 table integrations against the emulator', () => {
  it('should create one integration with a new role, list, read and delete it', async () => {
    // Arrange: the account holds one integration at most, so none may be left from elsewhere
    const before = (await (await app.request(BASE_PATH)).json()) as {
      integrations: S3TableIntegration[];
    };
    expect(before.integrations).toEqual([]);
    const roleName = uniqueName('lc-cw-s3t-role');
    const secondRoleName = uniqueName('lc-cw-s3t-role');

    // Act
    const created = await post({
      role: { newRoleName: roleName },
      encryption: { algorithm: 'aws:kms', kmsKeyArn: KMS_KEY_ARN },
    });
    createdRoleNames.push(roleName);
    const { integration } = (await created.json()) as { integration: S3TableIntegration };
    createdArns.push(integration.arn);
    const second = await post({
      role: { newRoleName: secondRoleName },
      encryption: { algorithm: 'AES256', kmsKeyArn: null },
    });
    const secondRole = await app.request(`/api/iam/roles/${secondRoleName}`);
    const role = await app.request(`/api/iam/roles/${roleName}`);
    const list = (await (await app.request(BASE_PATH)).json()) as {
      integrations: S3TableIntegration[];
    };
    const read = await app.request(integrationPath(integration.arn));
    const deleted = await app.request(integrationPath(integration.arn), { method: 'DELETE' });
    const missing = await app.request(integrationPath(integration.arn));
    const deletedAgain = await app.request(integrationPath(integration.arn), {
      method: 'DELETE',
    });

    // Assert
    expect(created.status).toBe(HTTP_CREATED);
    expect(integration).toMatchObject({
      status: 'ACTIVE',
      roleArn: `arn:aws:iam::000000000000:role/${roleName}`,
      encryption: { algorithm: 'aws:kms', kmsKeyArn: KMS_KEY_ARN },
    });
    expect(integration.destinationTableBucketArn).toMatch(
      /^arn:aws:s3tables:us-east-1:000000000000:bucket\/aws-cloudwatch-telemetry-/,
    );
    expect(second.status).toBe(HTTP_CONFLICT);
    expect(secondRole.status).toBe(HTTP_NOT_FOUND);
    expect(role.status).toBe(HTTP_OK);
    expect(JSON.stringify(await role.json())).toContain('logs.amazonaws.com');
    expect(list.integrations.map((listed) => listed.arn)).toEqual([integration.arn]);
    expect(read.status).toBe(HTTP_OK);
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(missing.status).toBe(HTTP_NOT_FOUND);
    expect(deletedAgain.status).toBe(HTTP_NOT_FOUND);
  });
});
