import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { removeBuckets, sendS3 } from '../s3-live-test.js';
import type { BucketPermissions } from './permissions-service.js';

const BLOCK_NOTHING = {
  blockPublicAcls: false,
  ignorePublicAcls: false,
  blockPublicPolicy: false,
  restrictPublicBuckets: false,
};

function publicReadPolicy(bucket: string): string {
  return JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Sid: 'PublicRead',
        Effect: 'Allow',
        Principal: '*',
        Action: 's3:GetObject',
        Resource: `arn:aws:s3:::${bucket}/*`,
      },
    ],
  });
}

describeLive('S3 bucket permissions on the emulator', () => {
  const bucket = uniqueName('lc-s3b-perm');

  async function getPermissions(): Promise<BucketPermissions> {
    return (await sendS3<BucketPermissions>(`/buckets/${bucket}/permissions`)).body;
  }

  beforeAll(async () => {
    await sendS3('/buckets', 'POST', { name: bucket });
  });

  afterAll(async () => {
    await removeBuckets([bucket]);
  });

  it('should start private, with ACLs disabled and every block on', async () => {
    const permissions = await getPermissions();

    expect(permissions.access).toBe('not-public');
    expect(permissions.ownership).toEqual({ status: 'ok', value: 'BucketOwnerEnforced' });
    expect(permissions.policy).toEqual({ status: 'ok', value: null });
    expect(permissions.publicAccessBlock).toMatchObject({ value: { blockPublicPolicy: true } });
    expect(permissions.acl).toMatchObject({
      value: { grants: [{ grantee: 'owner', permissions: expect.arrayContaining(['WRITE']) }] },
    });
  });

  it('should refuse a public policy until the block is off, then report it as public', async () => {
    const path = `/buckets/${bucket}`;
    const body = { policy: publicReadPolicy(bucket) };

    const refused = await sendS3(`${path}/policy`, 'PUT', body);
    await sendS3(`${path}/public-access-block`, 'PUT', BLOCK_NOTHING);
    const accepted = await sendS3(`${path}/policy`, 'PUT', body);

    expect(refused.status).toBe(403);
    expect(accepted.status).toBe(204);
    expect((await getPermissions()).access).toBe('public');

    const deleted = await sendS3(`${path}/policy`, 'DELETE');
    expect(deleted.status).toBe(204);
    expect((await getPermissions()).policy).toEqual({ status: 'ok', value: null });
  });

  it('should keep ACL grants once ACLs are enabled', async () => {
    const path = `/buckets/${bucket}`;
    const grants = [
      { grantee: 'owner', permissions: ['READ', 'WRITE', 'READ_ACP', 'WRITE_ACP'] },
      { grantee: 'log-delivery', permissions: ['WRITE', 'READ_ACP'] },
    ];

    const refused = await sendS3(`${path}/acl`, 'PUT', { grants });
    await sendS3(`${path}/public-access-block`, 'PUT', BLOCK_NOTHING);
    await sendS3(`${path}/ownership`, 'PUT', { ownership: 'BucketOwnerPreferred' });
    const accepted = await sendS3(`${path}/acl`, 'PUT', { grants });

    expect(refused.body).toMatchObject({ error: { code: 'AccessControlListNotSupported' } });
    expect(accepted.status).toBe(204);
    const permissions = await getPermissions();
    expect(permissions.access).toBe('objects-can-be-public');
    expect(permissions.acl).toMatchObject({ value: { grants } });
  });

  it('should store CORS rules, name a wrong method and remove the rules again', async () => {
    const path = `/buckets/${bucket}/cors`;
    const rule = { AllowedHeaders: ['*'], AllowedMethods: ['GET'], AllowedOrigins: ['*'] };

    const refused = await sendS3(path, 'PUT', { rules: [{ ...rule, AllowedMethods: ['FETCH'] }] });
    const accepted = await sendS3(path, 'PUT', { rules: [rule] });

    expect(refused.status).toBe(400);
    expect(accepted.status).toBe(204);
    const { cors } = await getPermissions();
    expect(cors.status === 'ok' && cors.value ? JSON.parse(cors.value) : null).toEqual([rule]);

    await sendS3(path, 'PUT', { rules: [] });
    expect((await getPermissions()).cors).toEqual({ status: 'ok', value: null });
  });
});
