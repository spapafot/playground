import {
  DeleteObjectsCommand,
  GetObjectAclCommand,
  GetObjectTaggingCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  ListObjectVersionsCommand,
  PutObjectAclCommand,
  PutObjectRetentionCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestS3Context, withApiErrors } from '../s3-test-context.js';
import { createObjectsRoutes } from './routes.js';

const s3Mock = mockClient(S3Client);
const OLDER = new Date('2026-01-01T00:00:00Z');
const NEWER = new Date('2026-02-01T00:00:00Z');

function call(method: string, path: string, body?: unknown) {
  const routes = withApiErrors(createObjectsRoutes(createTestS3Context()));
  return callRoute(routes, `/buckets/photos${path}`, method, body);
}

describe('S3 objects routes', () => {
  beforeEach(() => {
    s3Mock.reset();
  });

  it('should separate folders from objects and hide the folder placeholder', async () => {
    s3Mock.on(ListObjectsV2Command).resolves({
      CommonPrefixes: [{ Prefix: 'docs/archive/' }],
      Contents: [
        { Key: 'docs/', Size: 0 },
        { Key: 'docs/hello.txt', Size: 17, ETag: '"abc"', StorageClass: 'STANDARD' },
      ],
    });

    const { body } = await call('GET', '/objects?prefix=docs%2F');

    expect(body).toMatchObject({
      folders: [{ prefix: 'docs/archive/' }],
      objects: [{ key: 'docs/hello.txt' }],
      nextContinuationToken: null,
    });
  });

  it('should merge versions and delete markers, the latest of a key first', async () => {
    s3Mock.on(ListObjectVersionsCommand).resolves({
      Versions: [
        { Key: 'b.txt', VersionId: 'b1', IsLatest: true, LastModified: OLDER, Size: 1 },
        { Key: 'a.txt', VersionId: 'a1', IsLatest: false, LastModified: NEWER, Size: 1 },
      ],
      DeleteMarkers: [{ Key: 'a.txt', VersionId: 'a2', IsLatest: true, LastModified: NEWER }],
      IsTruncated: true,
      NextKeyMarker: 'b.txt',
      NextVersionIdMarker: 'b1',
    });

    const { body } = await call('GET', '/object-versions');

    expect(body).toMatchObject({
      versions: [
        { key: 'a.txt', versionId: 'a2', isDeleteMarker: true },
        { key: 'a.txt', versionId: 'a1', isDeleteMarker: false },
        { key: 'b.txt', versionId: 'b1' },
      ],
      nextMarker: { keyMarker: 'b.txt', versionIdMarker: 'b1' },
    });
  });

  it('should tell a running restore from a finished one in both lists', async () => {
    const running = { IsRestoreInProgress: true };
    const finished = { IsRestoreInProgress: false, RestoreExpiryDate: NEWER };
    s3Mock.on(ListObjectsV2Command).resolves({
      Contents: [
        { Key: 'running.txt', StorageClass: 'GLACIER', RestoreStatus: running },
        { Key: 'frozen.txt', StorageClass: 'GLACIER' },
      ],
    });
    s3Mock.on(ListObjectVersionsCommand).resolves({
      Versions: [{ Key: 'done.txt', VersionId: 'v1', RestoreStatus: finished }],
    });

    const objects = await call('GET', '/objects');
    const versions = await call('GET', '/object-versions');

    expect(objects.body).toMatchObject({
      objects: [
        { key: 'running.txt', restore: { isOngoing: true, expiresAt: null } },
        { key: 'frozen.txt', restore: null },
      ],
    });
    expect(versions.body).toMatchObject({
      versions: [
        { key: 'done.txt', restore: { isOngoing: false, expiresAt: NEWER.toISOString() } },
      ],
    });
    const inputs = [ListObjectsV2Command, ListObjectVersionsCommand].map(
      (command) => s3Mock.commandCalls(command as typeof ListObjectsV2Command)[0]?.args[0].input,
    );
    expect(inputs).toEqual([
      expect.objectContaining({ OptionalObjectAttributes: ['RestoreStatus'] }),
      expect.objectContaining({ OptionalObjectAttributes: ['RestoreStatus'] }),
    ]);
  });

  it('should not ask a directory bucket for restore states', async () => {
    s3Mock.on(ListObjectsV2Command).resolves({});
    const routes = withApiErrors(createObjectsRoutes(createTestS3Context()));

    await callRoute(routes, '/buckets/fast--use1-az4--x-s3/objects', 'GET');

    expect(
      s3Mock.commandCalls(ListObjectsV2Command)[0]?.args[0].input.OptionalObjectAttributes,
    ).toBeUndefined();
  });

  it('should leave the versions of longer keys out of an object page', async () => {
    s3Mock.on(ListObjectVersionsCommand).resolves({
      Versions: [
        { Key: 'a.txt', VersionId: 'a1', IsLatest: true },
        { Key: 'a.txt.bak', VersionId: 'x1', IsLatest: true },
      ],
      IsTruncated: true,
      NextKeyMarker: 'a.txt.bak',
    });

    const { body } = await call('GET', '/object/versions?key=a.txt');

    expect(body).toMatchObject({ versions: [{ versionId: 'a1' }] });
    expect(s3Mock.commandCalls(ListObjectVersionsCommand)).toHaveLength(1);
  });

  it('should read checksum, restore, expiration and lock from the headers', async () => {
    s3Mock.on(GetObjectTaggingCommand).resolves({ TagSet: [{ Key: 'team', Value: 'web' }] });
    s3Mock.on(GetObjectAclCommand).resolves({ Owner: { ID: 'owner-id' }, Grants: [] });
    s3Mock.on(HeadObjectCommand).resolves({
      ContentLength: 3,
      StorageClass: 'GLACIER',
      ServerSideEncryption: 'aws:kms',
      SSEKMSKeyId: 'key-arn',
      BucketKeyEnabled: true,
      ChecksumSHA256: 'sum',
      ChecksumType: 'FULL_OBJECT',
      Restore: 'ongoing-request="false", expiry-date="Fri, 18 Dec 2026 00:00:00 GMT"',
      Expiration: 'expiry-date="Mon, 28 Dec 2026 00:00:00 GMT", rule-id="old%2C%20files"',
      ObjectLockMode: 'GOVERNANCE',
      ObjectLockRetainUntilDate: NEWER,
      ObjectLockLegalHoldStatus: 'ON',
      WebsiteRedirectLocation: '/new',
    });

    const { body } = await call('GET', '/object?key=a.txt&versionId=v1');

    expect(body).toMatchObject({
      object: {
        owner: 'owner-id',
        tags: { team: 'web' },
        encryption: { type: 'aws:kms', kmsKeyId: 'key-arn', bucketKeyEnabled: true },
        checksum: { algorithm: 'SHA256', type: 'FULL_OBJECT', value: 'sum' },
        restore: { isOngoing: false, expiresAt: '2026-12-18T00:00:00.000Z' },
        expiration: { date: '2026-12-28T00:00:00.000Z', ruleName: 'old, files' },
        legalHold: true,
        retention: { mode: 'GOVERNANCE', retainUntil: NEWER.toISOString() },
        systemMetadata: { 'x-amz-website-redirect-location': '/new' },
      },
    });
    expect(s3Mock.commandCalls(HeadObjectCommand)[0]?.args[0].input.VersionId).toBe('v1');
  });

  it('should delete keys, versions and folders, and say what S3 kept', async () => {
    s3Mock
      .on(ListObjectsV2Command, { Prefix: 'docs/' })
      .resolves({ Contents: [{ Key: 'docs/a.txt' }, { Key: 'docs/deep/b.txt' }] });
    s3Mock.on(DeleteObjectsCommand).resolves({
      Errors: [{ Key: 'locked.txt', VersionId: 'v1', Message: 'Protected by object lock.' }],
    });

    const { body } = await call('DELETE', '/objects', {
      keys: ['top.txt'],
      versions: [{ key: 'locked.txt', versionId: 'v1' }],
      prefixes: ['docs/'],
    });

    expect(body).toEqual({
      deletedCount: 3,
      failed: [{ key: 'locked.txt', versionId: 'v1', message: 'Protected by object lock.' }],
    });
    expect(s3Mock.commandCalls(DeleteObjectsCommand)[0]?.args[0].input.Delete?.Objects).toEqual([
      { Key: 'top.txt' },
      { Key: 'docs/a.txt' },
      { Key: 'docs/deep/b.txt' },
      { Key: 'locked.txt', VersionId: 'v1' },
    ]);
  });

  it('should not undo a retention that was extended since the page was opened', async () => {
    s3Mock.on(PutObjectRetentionCommand).resolves({});
    s3Mock.on(HeadObjectCommand).resolves({
      ObjectLockMode: 'GOVERNANCE',
      ObjectLockRetainUntilDate: NEWER,
    });
    const path = '/object/retention?key=a.txt';
    const body = { retention: null, bypassGovernance: true };
    const opened = { mode: 'GOVERNANCE', retainUntil: OLDER.toISOString() };

    const outdated = await call('PUT', path, { ...body, loaded: opened });
    const putsBefore = s3Mock.commandCalls(PutObjectRetentionCommand).length;
    const current = await call('PUT', path, {
      ...body,
      loaded: { ...opened, retainUntil: NEWER.toISOString() },
    });

    expect(outdated).toMatchObject({
      status: 409,
      body: { error: { code: 'ChangedSinceOpened' } },
    });
    expect(putsBefore).toBe(0);
    expect(current.status).toBe(204);
  });

  it('should not replace an object ACL that changed since the page was opened', async () => {
    s3Mock.on(GetObjectAclCommand).resolves({ Owner: { ID: 'owner-id' }, Grants: [] });
    s3Mock.on(PutObjectAclCommand).resolves({});
    const everyone = { grantee: 'everyone', canonicalId: null, permissions: ['READ'] };
    const path = '/object/acl?key=a.txt';

    const outdated = await call('PUT', path, {
      grants: [everyone],
      loaded: { ownerId: 'owner-id', grants: [everyone] },
    });
    const putsBefore = s3Mock.commandCalls(PutObjectAclCommand).length;
    const current = await call('PUT', path, {
      grants: [everyone],
      loaded: { ownerId: 'owner-id', grants: [] },
    });

    expect(outdated.status).toBe(409);
    expect(putsBefore).toBe(0);
    expect(current.status).toBe(204);
  });

  it('should send an empty retention to remove one', async () => {
    s3Mock.on(PutObjectRetentionCommand).resolves({});

    const { status } = await call('PUT', '/object/retention?key=a.txt', {
      retention: null,
      bypassGovernance: true,
    });

    expect(status).toBe(204);
    expect(s3Mock.commandCalls(PutObjectRetentionCommand)[0]?.args[0].input).toMatchObject({
      Retention: {},
      BypassGovernanceRetention: true,
    });
  });

  it('should sign a link to the emulator for at most 12 hours', async () => {
    const tooLong = await call('POST', '/object/presigned-url?key=a.txt', {
      expiresInSeconds: 43_201,
    });
    const { status, body } = await call('POST', '/object/presigned-url?key=a%2Fb%20c.txt', {
      expiresInSeconds: 60,
    });

    const { url } = body as { url: string };
    expect(tooLong.status).toBe(400);
    expect(status).toBe(201);
    expect(url).toMatch(/^https:\/\/127\.0\.0\.1:9297\/photos\/a\/b%20c\.txt\?/);
    expect(new URL(url).searchParams.get('X-Amz-Expires')).toBe('60');
    expect(new URL(url).searchParams.get('X-Amz-Signature')).toBeTruthy();
  });
});
