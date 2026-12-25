import {
  GetBucketAclCommand,
  GetBucketCorsCommand,
  GetBucketPolicyCommand,
  GetPublicAccessBlockCommand,
  PutBucketAclCommand,
  PutBucketCorsCommand,
  PutBucketPolicyCommand,
  PutObjectAclCommand,
  PutPublicAccessBlockCommand,
  type CORSRule,
} from '@aws-sdk/client-s3';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import type { AccessControlList } from '../s3-acl.js';
import type { Section } from '../s3-common.js';
import { putTextObject, removeBuckets, sendS3 } from '../s3-live-test.js';
import type { BucketPermissions } from './permissions-service.js';

const CHANGED = { status: 409, body: { error: { code: 'ChangedSinceOpened' } } };

function valueOf<Value>(section: Section<Value>): Value {
  if (section.status !== 'ok') throw new Error(`The section is ${section.status}`);
  return section.value;
}

/** Another client changes a setting between the moment a page reads it and its save. */
describeLive('Saves of S3 permissions next to other clients', () => {
  const config = loadConfig();
  const s3 = new ClientFactory(config, new EmulatorConnection(config)).s3;
  const bucket = uniqueName('lc-sto-permissions');
  const path = `/buckets/${bucket}`;

  async function getPermissions(): Promise<BucketPermissions> {
    return (await sendS3<BucketPermissions>(`${path}/permissions`)).body;
  }

  beforeAll(async () => {
    await sendS3('/buckets', 'POST', {
      name: bucket,
      ownership: 'ObjectWriter',
      publicAccessBlock: {
        blockPublicAcls: false,
        ignorePublicAcls: false,
        blockPublicPolicy: false,
        restrictPublicBuckets: false,
      },
    });
  });

  afterAll(async () => {
    await removeBuckets([bucket]);
  });

  it('should not replace a bucket policy that somebody else saved', async () => {
    const policyOf = (sid: string) =>
      JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Sid: sid,
            Effect: 'Deny',
            Principal: '*',
            Action: 's3:GetObject',
            Resource: `arn:aws:s3:::${bucket}/${sid}`,
          },
        ],
      });
    const opened = valueOf((await getPermissions()).policy);
    await s3().send(new PutBucketPolicyCommand({ Bucket: bucket, Policy: policyOf('Theirs') }));

    const refused = await sendS3(`${path}/policy`, 'PUT', {
      policy: policyOf('Mine'),
      loaded: opened,
    });
    const kept = await s3().send(new GetBucketPolicyCommand({ Bucket: bucket }));
    const saved = await sendS3(`${path}/policy`, 'PUT', {
      policy: policyOf('Mine'),
      loaded: valueOf((await getPermissions()).policy),
    });

    expect(opened).toBeNull();
    expect(refused).toMatchObject(CHANGED);
    expect(kept.Policy).toContain('Theirs');
    expect(saved.status).toBe(204);
    const stored = await s3().send(new GetBucketPolicyCommand({ Bucket: bucket }));
    expect(stored.Policy).toContain('Mine');
  });

  it('should not replace CORS rules that somebody else saved', async () => {
    const theirs: CORSRule = {
      ID: 'theirs',
      AllowedMethods: ['GET'],
      AllowedOrigins: ['*'],
      MaxAgeSeconds: 5,
    };
    const mine: CORSRule = { ID: 'mine', AllowedMethods: ['PUT'], AllowedOrigins: ['*'] };
    const opened = valueOf((await getPermissions()).cors);
    await s3().send(
      new PutBucketCorsCommand({ Bucket: bucket, CORSConfiguration: { CORSRules: [theirs] } }),
    );

    const refused = await sendS3(`${path}/cors`, 'PUT', { rules: [mine], loaded: opened });
    const loaded = valueOf((await getPermissions()).cors);
    const saved = await sendS3(`${path}/cors`, 'PUT', { rules: [mine], loaded });

    expect(refused).toMatchObject(CHANGED);
    expect(JSON.parse(loaded ?? '')).toEqual([theirs]);
    expect(saved.status).toBe(204);
    const stored = await s3().send(new GetBucketCorsCommand({ Bucket: bucket }));
    expect(stored.CORSRules).toEqual([mine]);
  });

  it('should not replace a bucket ACL that somebody else saved', async () => {
    const opened = valueOf((await getPermissions()).acl);
    await s3().send(new PutBucketAclCommand({ Bucket: bucket, ACL: 'authenticated-read' }));

    const refused = await sendS3(`${path}/acl`, 'PUT', { grants: opened.grants, loaded: opened });
    const kept = await s3().send(new GetBucketAclCommand({ Bucket: bucket }));
    const loaded = valueOf((await getPermissions()).acl);
    const saved = await sendS3(`${path}/acl`, 'PUT', { grants: opened.grants, loaded });

    expect(refused).toMatchObject(CHANGED);
    expect(kept.Grants?.length).toBeGreaterThan(1);
    expect(saved.status).toBe(204);
    expect(valueOf((await getPermissions()).acl)).toEqual(opened);
  });

  it('should not replace an object ACL that somebody else saved', async () => {
    const key = 'shared.txt';
    await putTextObject(bucket, key, 'shared');
    const aclPath = `${path}/object/acl?key=${key}`;
    const getAcl = async () => (await sendS3<{ acl: AccessControlList }>(aclPath)).body.acl;
    const opened = await getAcl();
    await s3().send(
      new PutObjectAclCommand({ Bucket: bucket, Key: key, ACL: 'authenticated-read' }),
    );

    const refused = await sendS3(aclPath, 'PUT', { grants: opened.grants, loaded: opened });
    const loaded = await getAcl();
    const saved = await sendS3(aclPath, 'PUT', { grants: opened.grants, loaded });

    expect(refused).toMatchObject(CHANGED);
    expect(loaded.grants).toHaveLength(2);
    expect(saved.status).toBe(204);
    expect(await getAcl()).toEqual(opened);
  });

  it('should change one public access setting and keep the others', async () => {
    await s3().send(
      new PutPublicAccessBlockCommand({
        Bucket: bucket,
        PublicAccessBlockConfiguration: { BlockPublicPolicy: true, RestrictPublicBuckets: true },
      }),
    );

    const saved = await sendS3(`${path}/public-access-block`, 'PUT', {
      restrictPublicBuckets: false,
    });

    expect(saved.status).toBe(204);
    const stored = await s3().send(new GetPublicAccessBlockCommand({ Bucket: bucket }));
    expect(stored.PublicAccessBlockConfiguration).toEqual({
      BlockPublicAcls: false,
      IgnorePublicAcls: false,
      BlockPublicPolicy: true,
      RestrictPublicBuckets: false,
    });
  });
});
