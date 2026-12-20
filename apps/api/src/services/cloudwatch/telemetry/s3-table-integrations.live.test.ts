import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { S3TableIntegrationDataSource } from './s3-table-integration-sources-service.js';
import type { S3TableIntegration } from './s3-table-integrations-service.js';

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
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

function sourcesPath(arn: string): string {
  return `${integrationPath(arn)}/sources`;
}

function associate(arn: string, body: unknown) {
  return app.request(sourcesPath(arn), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function listSources(arn: string): Promise<S3TableIntegrationDataSource[]> {
  return (
    (await (await app.request(sourcesPath(arn))).json()) as {
      sources: S3TableIntegrationDataSource[];
    }
  ).sources;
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

  it('should refuse a taken new role name with a 400 and leave the role as it was', async () => {
    // Arrange
    const roleName = uniqueName('lc-cw-s3t-taken');
    const trustPolicy = JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        { Effect: 'Allow', Principal: { Service: 'ec2.amazonaws.com' }, Action: 'sts:AssumeRole' },
      ],
    });
    const role = await app.request('/api/iam/roles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roleName, trustPolicy }),
    });
    expect(role.status).toBe(HTTP_CREATED);
    createdRoleNames.push(roleName);

    // Act
    const refused = await post({
      role: { newRoleName: roleName },
      encryption: { algorithm: 'AES256', kmsKeyArn: null },
    });
    const list = (await (await app.request(BASE_PATH)).json()) as {
      integrations: S3TableIntegration[];
    };
    const kept = await app.request(`/api/iam/roles/${roleName}`);

    // Assert: a 409 would read as the account's one integration
    expect(refused.status).toBe(HTTP_BAD_REQUEST);
    expect(await refused.json()).toMatchObject({
      error: {
        code: 'RoleNameTakenException',
        message: `A role named ${roleName} already exists. Choose it as an existing role or enter another name.`,
      },
    });
    expect(list.integrations).toEqual([]);
    expect(kept.status).toBe(HTTP_OK);
    expect(JSON.stringify(await kept.json())).toContain('ec2.amazonaws.com');
  });

  it('should associate a data source, list it and remove it', async () => {
    // Arrange: the emulator doesn't check the role, so none is made
    const created = await post({
      role: { roleArn: `arn:aws:iam::000000000000:role/${uniqueName('lc-cw-s3s-role')}` },
      encryption: { algorithm: 'AES256', kmsKeyArn: null },
    });
    expect(created.status).toBe(HTTP_CREATED);
    const { integration } = (await created.json()) as { integration: S3TableIntegration };
    createdArns.push(integration.arn);

    // Act
    const associated = await associate(integration.arn, { name: 'lc_cw_s3s_vpc', type: 'flow' });
    const { identifier } = (await associated.json()) as { identifier: string };
    const again = await associate(integration.arn, { name: 'lc_cw_s3s_vpc', type: 'flow' });
    const refused = await associate(integration.arn, { name: 'lc-cw-s3s', type: 'flow' });
    const listed = await listSources(integration.arn);
    const removed = await app.request(`${sourcesPath(integration.arn)}/${identifier}`, {
      method: 'DELETE',
    });
    const afterRemove = await listSources(integration.arn);
    const removedMissing = await app.request(`${sourcesPath(integration.arn)}/missing-source`, {
      method: 'DELETE',
    });
    await app.request(integrationPath(integration.arn), { method: 'DELETE' });
    const listMissing = await app.request(sourcesPath(integration.arn));
    const associateMissing = await associate(integration.arn, { name: 'lc_cw_s3s', type: 'flow' });

    // Assert
    expect(associated.status).toBe(HTTP_CREATED);
    expect(((await again.json()) as { identifier: string }).identifier).toBe(identifier);
    expect(refused.status).toBe(HTTP_BAD_REQUEST);
    expect(listed).toEqual([
      {
        identifier,
        name: 'lc_cw_s3s_vpc',
        type: 'flow',
        status: 'ACTIVE',
        statusReason: null,
        created: expect.any(String),
      },
    ]);
    expect(removed.status).toBe(HTTP_NO_CONTENT);
    // Its data is deleted after the call, and the association is listed until then
    expect(afterRemove.map((source) => source.status)).toEqual(['DATA_SOURCE_DELETE_IN_PROGRESS']);
    expect(removedMissing.status).toBe(HTTP_NOT_FOUND);
    expect(listMissing.status).toBe(HTTP_NOT_FOUND);
    expect(associateMissing.status).toBe(HTTP_NOT_FOUND);
  });
});
