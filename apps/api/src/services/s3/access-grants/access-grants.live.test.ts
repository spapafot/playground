import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { callRoute } from '../shared/area-test-context.js';
import {
  createLiveBucket,
  expectLive,
  liveS3App,
  removeLiveBucket,
} from '../shared/live-test-helpers.js';
import type { AccessGrantsInstance } from './access-grants-service.js';
import type { AccessGrant, AccessGrantsLocation } from './grants-service.js';

const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-s3a-grants';
const API_PATH = '/api/s3/access-grants';

/** Marks the instance of these tests: the account has only one, which may be the user's own. */
const TEST_TAGS = { 'lc-s3a': 'live' };

async function readInstance(): Promise<AccessGrantsInstance | null> {
  return (
    await expectLive<{ instance: AccessGrantsInstance | null }>(200, '/access-grants/instance')
  ).instance;
}

async function removeTestInstance(): Promise<void> {
  const instance = await readInstance();
  if (!instance) return;
  if (!('lc-s3a' in instance.tags)) {
    throw new Error('The emulator has an S3 Access Grants instance. Delete it to run these tests.');
  }
  // Grants first: a location with grants can't be deregistered
  for (const collection of ['grants', 'locations']) {
    const { body } = await callRoute(liveS3App, `${API_PATH}/${collection}`);
    for (const { id } of (body as Record<string, { id: string }[]>)[collection] ?? []) {
      await callRoute(liveS3App, `${API_PATH}/${collection}/${id}`, 'DELETE');
    }
  }
  await callRoute(liveS3App, `${API_PATH}/instance`, 'DELETE');
}

describeLive('S3 Access Grants against the emulator', () => {
  let bucketName = '';

  beforeAll(async () => {
    await removeTestInstance();
    bucketName = await createLiveBucket('grants');
  });

  afterAll(async () => {
    await removeTestInstance();
    await removeLiveBucket(bucketName);
  });

  it('should manage the instance, its policy and its tags', async () => {
    expect(await readInstance()).toBeNull();

    const { instance } = await expectLive<{ instance: AccessGrantsInstance }>(
      201,
      '/access-grants/instance',
      'POST',
      { tags: { ...TEST_TAGS, old: '1' } },
    );
    const policy = JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: 'arn:aws:iam::000000000000:root' },
          Action: 's3:ListAccessGrants',
          Resource: instance.arn,
        },
      ],
    });
    await expectLive(204, '/access-grants/instance/policy', 'PUT', { policy });
    await expectLive(204, '/access-grants/instance/tags', 'PUT', {
      tags: { ...TEST_TAGS, team: 's3' },
    });
    const changed = await readInstance();

    expect(changed?.tags).toEqual({ ...TEST_TAGS, team: 's3' });
    expect(JSON.parse(changed?.policy ?? '')).toEqual(JSON.parse(policy));
    await expectLive(204, '/access-grants/instance/policy', 'DELETE');
    expect((await readInstance())?.policy).toBeNull();
    await expectLive(204, '/access-grants/instance', 'DELETE');
    expect(await readInstance()).toBeNull();
  });

  it('should register locations and grant access to them', async () => {
    await expectLive(201, '/access-grants/instance', 'POST', { tags: TEST_TAGS });
    const { location } = await expectLive<{ location: { id: string } }>(
      201,
      '/access-grants/locations',
      'POST',
      { scope: `s3://${bucketName}`, roleArn: ROLE_ARN },
    );
    await expectLive(204, `/access-grants/locations/${location.id}`, 'PUT', {
      roleArn: `${ROLE_ARN}-2`,
    });
    const { grant } = await expectLive<{ grant: { id: string } }>(
      201,
      '/access-grants/grants',
      'POST',
      {
        locationId: location.id,
        subprefix: 'logs/*',
        permission: 'READWRITE',
        granteeType: 'DIRECTORY_GROUP',
        granteeId: 'finance',
      },
    );

    const { locations } = await expectLive<{ locations: AccessGrantsLocation[] }>(
      200,
      '/access-grants/locations',
    );
    const { grants } = await expectLive<{ grants: AccessGrant[] }>(200, '/access-grants/grants');

    expect(locations).toMatchObject([
      { id: location.id, scope: `s3://${bucketName}`, roleArn: `${ROLE_ARN}-2` },
    ]);
    expect(grants).toMatchObject([
      {
        id: grant.id,
        scope: `s3://${bucketName}/logs/*`,
        permission: 'READWRITE',
        granteeId: 'finance',
      },
    ]);
    await expectLive(400, `/access-grants/locations/${location.id}`, 'DELETE');
    await expectLive(204, `/access-grants/grants/${grant.id}`, 'DELETE');
    await expectLive(204, `/access-grants/locations/${location.id}`, 'DELETE');
  });

  it('should tag one location and one grant', async () => {
    await removeTestInstance();
    await expectLive(201, '/access-grants/instance', 'POST', { tags: TEST_TAGS });
    const { location } = await expectLive<{ location: { id: string } }>(
      201,
      '/access-grants/locations',
      'POST',
      { scope: `s3://${bucketName}/tagged`, roleArn: ROLE_ARN },
    );
    const { grant } = await expectLive<{ grant: { id: string } }>(
      201,
      '/access-grants/grants',
      'POST',
      { locationId: location.id, permission: 'READ', granteeType: 'IAM', granteeId: ROLE_ARN },
    );
    const locationTags = `/access-grants/locations/${location.id}/tags`;
    const grantTags = `/access-grants/grants/${grant.id}/tags`;

    await expectLive(204, locationTags, 'PUT', { tags: { team: 'data', stage: 'test' } });
    await expectLive(204, locationTags, 'PUT', { tags: { team: 'data' } });
    await expectLive(204, grantTags, 'PUT', { tags: { reviewed: 'yes' } });

    expect(await expectLive(200, locationTags)).toEqual({ tags: { team: 'data' } });
    expect(await expectLive(200, grantTags)).toEqual({ tags: { reviewed: 'yes' } });
    await expectLive(204, `/access-grants/grants/${grant.id}`, 'DELETE');
    await expectLive(204, `/access-grants/locations/${location.id}`, 'DELETE');
  });

  it('should create a role that S3 Access Grants can assume', async () => {
    const roleName = uniqueName('lc-s3a-grants');

    const { role } = await expectLive<{ role: { name: string; servicePrincipals: string[] } }>(
      201,
      '/access-grants/service-roles',
      'POST',
      { roleName },
    );
    await callRoute(liveS3App, `/api/iam/roles/${roleName}`, 'DELETE');

    expect(role.servicePrincipals).toEqual(['access-grants.s3.amazonaws.com']);
  });
});
