import {
  GetObjectAclCommand,
  PutObjectAclCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { awsError, createTestS3Context, withApiErrors } from '../s3-test-context.js';
import { createObjectsRoutes } from './routes.js';

const s3Mock = mockClient(S3Client);
const routes = withApiErrors(createObjectsRoutes(createTestS3Context()));

function upload(settings?: unknown, rawSettings = JSON.stringify(settings)) {
  const search = new URLSearchParams({ key: 'a/b.txt' });
  if (rawSettings) search.set('settings', rawSettings);
  return routes.request(`/buckets/photos/object?${search}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'text/plain' },
    body: 'hello',
  });
}

describe('PUT /buckets/:bucket/object', () => {
  beforeEach(() => {
    s3Mock.reset();
    s3Mock.on(PutObjectCommand).resolves({ VersionId: 'v1' });
  });

  it('should leave every setting to the bucket when none is sent', async () => {
    const response = await upload();

    expect(response.status).toBe(201);
    const input = s3Mock.commandCalls(PutObjectCommand)[0]?.args[0].input;
    expect(input).toMatchObject({ Bucket: 'photos', Key: 'a/b.txt', ContentType: 'text/plain' });
    expect(input?.StorageClass).toBeUndefined();
    expect(input?.ServerSideEncryption).toBeUndefined();
  });

  it('should send the settings of the Upload page with the object', async () => {
    const response = await upload({
      storageClass: 'STANDARD_IA',
      encryption: { type: 'aws:kms', kmsKeyId: 'alias/photos', bucketKeyEnabled: true },
      checksum: { algorithm: 'SHA256', value: 'YWJj' },
      tags: { team: 'a b', x: '1&2' },
      metadata: { system: { 'Content-Type': 'text/markdown' }, user: { origin: 'form' } },
    });

    expect(response.status).toBe(201);
    expect(s3Mock.commandCalls(PutObjectCommand)[0]?.args[0].input).toMatchObject({
      StorageClass: 'STANDARD_IA',
      ServerSideEncryption: 'aws:kms',
      SSEKMSKeyId: 'alias/photos',
      BucketKeyEnabled: true,
      ChecksumAlgorithm: 'SHA256',
      ChecksumSHA256: 'YWJj',
      Tagging: 'team=a%20b&x=1%262',
      ContentType: 'text/markdown',
      Metadata: { origin: 'form' },
    });
    expect(s3Mock.commandCalls(PutObjectAclCommand)).toHaveLength(0);
  });

  it('should leave the Bucket Key of a directory bucket upload to S3', async () => {
    const search = new URLSearchParams({
      key: 'a.txt',
      settings: JSON.stringify({
        encryption: { type: 'aws:kms', kmsKeyId: 'key-arn', bucketKeyEnabled: true },
      }),
    });

    const response = await routes.request(`/buckets/logs--use1-az4--x-s3/object?${search}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'text/plain' },
      body: 'hello',
    });

    expect(response.status).toBe(201);
    const input = s3Mock.commandCalls(PutObjectCommand)[0]?.args[0].input;
    expect(input).toMatchObject({ ServerSideEncryption: 'aws:kms', SSEKMSKeyId: 'key-arn' });
    expect(input?.BucketKeyEnabled).toBeUndefined();
  });

  it('should take the storage class of a directory bucket', async () => {
    const response = await upload({ storageClass: 'EXPRESS_ONEZONE' });

    expect(response.status).toBe(201);
    expect(s3Mock.commandCalls(PutObjectCommand)[0]?.args[0].input.StorageClass).toBe(
      'EXPRESS_ONEZONE',
    );
  });

  it('should set the ACL on the version it uploaded', async () => {
    s3Mock.on(GetObjectAclCommand).resolves({ Owner: { ID: 'me' } });
    s3Mock.on(PutObjectAclCommand).resolves({});

    await upload({ grants: [{ grantee: 'everyone', permissions: ['READ'] }] });

    expect(s3Mock.commandCalls(PutObjectAclCommand)[0]?.args[0].input).toMatchObject({
      Key: 'a/b.txt',
      VersionId: 'v1',
      AccessControlPolicy: {
        Grants: [
          {
            Grantee: { URI: 'http://acs.amazonaws.com/groups/global/AllUsers' },
            Permission: 'READ',
          },
        ],
      },
    });
  });

  it('should say that the object is there when only its ACL is refused', async () => {
    s3Mock.on(GetObjectAclCommand).resolves({ Owner: { ID: 'me' } });
    s3Mock.on(PutObjectAclCommand).rejects(awsError('AccessDenied', 403, 'Access Denied'));

    const response = await upload({ grants: [{ grantee: 'everyone', permissions: ['READ'] }] });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      error: {
        code: 'AccessDenied',
        message:
          'The object was uploaded, but its access control list (ACL) was not saved. Access Denied',
      },
    });
  });

  it('should refuse settings it cannot read', async () => {
    const malformed = await upload(undefined, '{"tags":');
    const unknownClass = await upload({ storageClass: 'FROZEN' });
    const badChecksum = await upload({ checksum: { algorithm: 'CRC32', value: 'not base64!' } });

    expect([malformed.status, unknownClass.status, badChecksum.status]).toEqual([400, 400, 400]);
    expect(s3Mock.commandCalls(PutObjectCommand)).toHaveLength(0);
  });
});
