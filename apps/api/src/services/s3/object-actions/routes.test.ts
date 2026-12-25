import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectAclCommand,
  GetObjectTaggingCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectAclCommand,
  PutObjectTaggingCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { awsError, callRoute, createTestS3Context, withApiErrors } from '../s3-test-context.js';
import { createObjectActionsRoutes } from './routes.js';

const s3Mock = mockClient(S3Client);
const EVERYONE = 'http://acs.amazonaws.com/groups/global/AllUsers';
const A_TXT = { targets: { objects: [{ key: 'docs/a.txt' }] } };

function run(action: string, body: unknown) {
  const routes = withApiErrors(createObjectActionsRoutes(createTestS3Context()));
  return callRoute(routes, `/buckets/photos/object-actions/${action}`, 'POST', body);
}

function copies() {
  return s3Mock.commandCalls(CopyObjectCommand).map((call) => call.args[0].input);
}

describe('S3 object action routes', () => {
  beforeEach(() => {
    s3Mock.reset();
    s3Mock.onAnyCommand().resolves({});
    s3Mock.on(HeadObjectCommand).resolves({
      StorageClass: 'STANDARD_IA',
      ServerSideEncryption: 'aws:kms',
      SSEKMSKeyId: 'key-arn',
      BucketKeyEnabled: true,
      ContentType: 'text/plain',
      CacheControl: 'no-cache',
      WebsiteRedirectLocation: '/new',
      Metadata: { owner: 'me' },
      ContentLength: 5,
    });
    s3Mock.on(GetObjectAclCommand).resolves({
      Owner: { ID: 'owner-id' },
      Grants: [{ Grantee: { Type: 'CanonicalUser', ID: 'owner-id' }, Permission: 'FULL_CONTROL' }],
    });
  });

  it('should keep every other setting when the storage class is edited', async () => {
    s3Mock.on(GetObjectAclCommand).resolves({
      Owner: { ID: 'owner-id' },
      Grants: [{ Grantee: { Type: 'Group', URI: EVERYONE }, Permission: 'READ' }],
    });

    const { body } = await run('storage-class', { ...A_TXT, storageClass: 'GLACIER_IR' });

    expect(body).toEqual({ succeededCount: 1, failed: [] });
    expect(copies()).toEqual([
      {
        Bucket: 'photos',
        Key: 'docs/a.txt',
        CopySource: 'photos/docs/a.txt',
        StorageClass: 'GLACIER_IR',
        ServerSideEncryption: 'aws:kms',
        SSEKMSKeyId: 'key-arn',
        BucketKeyEnabled: true,
        WebsiteRedirectLocation: '/new',
      },
    ]);
    expect(
      s3Mock.commandCalls(PutObjectAclCommand)[0]?.args[0].input.AccessControlPolicy?.Grants,
    ).toEqual([{ Grantee: { Type: 'Group', URI: EVERYONE }, Permission: 'READ' }]);
  });

  it('should take the bucket default when the encryption is cleared', async () => {
    await run('encryption', { ...A_TXT, encryption: null });

    expect(copies()[0]).not.toHaveProperty('ServerSideEncryption');
  });

  it('should add to or replace the metadata', async () => {
    const metadata = { system: { 'Content-Language': 'en' }, user: { team: 'web' } };

    await run('metadata', { ...A_TXT, mode: 'add', metadata });
    await run('metadata', { ...A_TXT, mode: 'replace', metadata });

    expect(copies()).toMatchObject([
      {
        MetadataDirective: 'REPLACE',
        ContentType: 'text/plain',
        CacheControl: 'no-cache',
        ContentLanguage: 'en',
        WebsiteRedirectLocation: '/new',
        Metadata: { owner: 'me', team: 'web' },
      },
      { MetadataDirective: 'REPLACE', ContentLanguage: 'en', Metadata: { team: 'web' } },
    ]);
    expect(copies()[1]).not.toHaveProperty('ContentType');
  });

  it('should save only the metadata that the user changed on the page', async () => {
    // Elsewhere: Cache-Control was set and the owner changed
    const loaded = {
      system: { 'Content-Type': 'text/plain', 'x-amz-website-redirect-location': '/new' },
      user: { owner: 'you', old: 'yes' },
    };

    await run('metadata', {
      ...A_TXT,
      mode: 'replace',
      metadata: {
        system: { 'Content-Type': 'text/html', 'x-amz-website-redirect-location': '/new' },
        user: { owner: 'you', team: 'web' },
      },
      loaded,
    });

    expect(copies()).toMatchObject([
      {
        ContentType: 'text/html',
        CacheControl: 'no-cache',
        WebsiteRedirectLocation: '/new',
        Metadata: { owner: 'me', team: 'web' },
      },
    ]);
  });

  it('should refuse metadata a header can not carry', async () => {
    const { status } = await run('metadata', {
      ...A_TXT,
      mode: 'add',
      metadata: { user: { name: 'Ωμέγα' } },
    });

    expect(status).toBe(400);
  });

  it('should keep the folders below the one the objects were chosen in', async () => {
    s3Mock
      .on(ListObjectsV2Command, { Prefix: 'docs/img/' })
      .resolves({ Contents: [{ Key: 'docs/img/ü/b.png' }] });

    const { body } = await run('copy', {
      targets: { objects: [{ key: 'docs/a.txt', versionId: 'v1' }], prefixes: ['docs/img/'] },
      basePrefix: 'docs/',
      destinationBucket: 'backup',
      destinationPrefix: 'old/',
      copiesSettings: false,
    });

    expect(body).toEqual({ succeededCount: 2, failed: [] });
    expect(copies()).toEqual([
      { Bucket: 'backup', Key: 'old/a.txt', CopySource: 'photos/docs/a.txt?versionId=v1' },
      {
        Bucket: 'backup',
        Key: 'old/img/ü/b.png',
        CopySource: 'photos/docs/img/%C3%BC/b.png',
      },
    ]);
  });

  it('should copy between directory and general purpose buckets without ACLs', async () => {
    s3Mock.on(HeadObjectCommand).resolves({ StorageClass: 'EXPRESS_ONEZONE', ContentLength: 5 });
    const directoryBucket = 'logs--use1-az4--x-s3';
    const routes = withApiErrors(createObjectActionsRoutes(createTestS3Context()));

    const toGeneralPurpose = await callRoute(
      routes,
      `/buckets/${directoryBucket}/object-actions/copy`,
      'POST',
      { ...A_TXT, destinationBucket: 'photos', destinationPrefix: '', copiesSettings: true },
    );
    const toDirectory = await callRoute(routes, '/buckets/photos/object-actions/copy', 'POST', {
      ...A_TXT,
      destinationBucket: directoryBucket,
      destinationPrefix: 'new/',
      copiesSettings: true,
    });

    expect(toGeneralPurpose.body).toEqual({ succeededCount: 1, failed: [] });
    expect(toDirectory.body).toEqual({ succeededCount: 1, failed: [] });
    expect(copies().map((copy) => [copy.Bucket, copy.StorageClass])).toEqual([
      ['photos', 'STANDARD'],
      [directoryBucket, undefined],
    ]);
    expect(s3Mock.commandCalls(GetObjectAclCommand)).toHaveLength(0);
    expect(s3Mock.commandCalls(PutObjectAclCommand)).toHaveLength(0);
  });

  it('should leave the tags behind when it copies into a directory bucket', async () => {
    const directoryBucket = 'logs--use1-az4--x-s3';
    const copy = { ...A_TXT, destinationBucket: directoryBucket, destinationPrefix: '' };

    await run('copy', { ...copy, copiesSettings: true });
    await run('copy', { ...copy, copiesSettings: false });
    await run('copy', { ...copy, destinationBucket: 'backup', copiesSettings: false });

    expect(copies().map((input) => input.TaggingDirective)).toEqual([
      'REPLACE',
      'REPLACE',
      undefined,
    ]);
    expect(copies().map((input) => input.Tagging)).toEqual([undefined, undefined, undefined]);
  });

  it('should leave the Bucket Key to S3 when it edits the encryption in a directory bucket', async () => {
    const directoryBucket = 'logs--use1-az4--x-s3';
    const routes = withApiErrors(createObjectActionsRoutes(createTestS3Context()));
    const encryption = { type: 'aws:kms', kmsKeyId: 'key-arn', bucketKeyEnabled: true };

    const { body } = await callRoute(
      routes,
      `/buckets/${directoryBucket}/object-actions/encryption`,
      'POST',
      { ...A_TXT, encryption },
    );

    expect(body).toEqual({ succeededCount: 1, failed: [] });
    expect(copies()[0]).toMatchObject({ ServerSideEncryption: 'aws:kms', SSEKMSKeyId: 'key-arn' });
    expect(copies()[0]?.BucketKeyEnabled).toBeUndefined();
  });

  it('should keep the source of an object that could not be copied on a move', async () => {
    s3Mock
      .on(CopyObjectCommand, { Key: 'new/b.txt' })
      .rejects(awsError('InvalidObjectState', 403, 'The object is archived.'));

    const { body } = await run('move', {
      targets: { objects: [{ key: 'a.txt' }, { key: 'b.txt' }] },
      destinationBucket: 'photos',
      destinationPrefix: 'new/',
      copiesSettings: true,
    });

    expect(body).toEqual({
      succeededCount: 1,
      failed: [{ key: 'b.txt', message: 'The object is archived.' }],
    });
    const deleted = s3Mock.commandCalls(DeleteObjectCommand).map((call) => call.args[0].input.Key);
    expect(deleted).toEqual(['a.txt']);
  });

  it('should say what happened when the original of a moved object stays', async () => {
    s3Mock.on(DeleteObjectCommand).rejects(awsError('AccessDenied', 403, 'Access denied.'));

    const { body } = await run('move', {
      targets: { objects: [{ key: 'a.txt' }] },
      destinationBucket: 'photos',
      destinationPrefix: 'new/',
      copiesSettings: true,
    });

    expect(body).toMatchObject({
      failed: [
        {
          key: 'a.txt',
          message:
            'The object was copied to s3://photos/new/a.txt, but the original could not be deleted. Access denied.',
        },
      ],
    });
  });

  it('should say that an edited object lost its access control list', async () => {
    s3Mock.on(GetObjectAclCommand).resolves({
      Owner: { ID: 'owner-id' },
      Grants: [{ Grantee: { Type: 'Group', URI: EVERYONE }, Permission: 'READ' }],
    });
    s3Mock.on(PutObjectAclCommand).rejects(awsError('AccessDenied', 403, 'Access denied.'));

    const { body } = await run('storage-class', { ...A_TXT, storageClass: 'STANDARD' });

    expect(body).toMatchObject({
      failed: [
        {
          key: 'docs/a.txt',
          message:
            'The object was saved without the grants of its access control list, so set them again on s3://photos/docs/a.txt. Access denied.',
        },
      ],
    });
  });

  it('should refuse to move objects onto themselves or a folder into itself', async () => {
    const samePlace = await run('move', {
      ...A_TXT,
      basePrefix: 'docs/',
      destinationBucket: 'photos',
      destinationPrefix: 'docs/',
      copiesSettings: true,
    });
    const intoItself = await run('move', {
      targets: { prefixes: ['docs/'] },
      destinationBucket: 'photos',
      destinationPrefix: 'docs/old/',
      copiesSettings: true,
    });

    expect([samePlace.status, intoItself.status]).toEqual([400, 400]);
    expect(s3Mock.commandCalls(DeleteObjectCommand)).toHaveLength(0);
  });

  it('should rename within the folder, unless the name is taken', async () => {
    const taken = await run('rename', { key: 'docs/a.txt', newName: 'b.txt' });
    s3Mock.on(HeadObjectCommand, { Key: 'docs/c.txt' }).rejects(awsError('NotFound', 404));
    const renamed = await run('rename', { key: 'docs/a.txt', newName: 'c.txt' });

    expect(taken.status).toBe(409);
    expect(renamed.body).toEqual({ key: 'docs/c.txt' });
    expect(s3Mock.commandCalls(DeleteObjectCommand)[0]?.args[0].input.Key).toBe('docs/a.txt');
  });

  it('should remove the copy when the renamed object could not be deleted', async () => {
    s3Mock.on(HeadObjectCommand, { Key: 'docs/c.txt' }).rejects(awsError('NotFound', 404));
    s3Mock.on(CopyObjectCommand).resolves({ VersionId: 'copy-version' });
    s3Mock
      .on(DeleteObjectCommand, { Key: 'docs/a.txt' })
      .rejects(awsError('AccessDenied', 403, 'Access denied.'));
    const rename = () => run('rename', { key: 'docs/a.txt', newName: 'c.txt' });

    const cleanedUp = await rename();
    s3Mock.on(DeleteObjectCommand).rejects(awsError('AccessDenied', 403, 'Access denied.'));
    const leftBehind = await rename();

    expect(cleanedUp).toMatchObject({ body: { error: { message: 'Access denied.' } } });
    expect(s3Mock.commandCalls(DeleteObjectCommand)[1]?.args[0].input).toEqual({
      Bucket: 'photos',
      Key: 'docs/c.txt',
      VersionId: 'copy-version',
    });
    expect(leftBehind).toMatchObject({
      body: { error: { message: 'Access denied. A copy stays at s3://photos/docs/c.txt.' } },
    });
  });

  it('should add tags to the ones a version has', async () => {
    s3Mock.on(GetObjectTaggingCommand).resolves({ TagSet: [{ Key: 'old', Value: '1' }] });

    await run('tags', {
      targets: { objects: [{ key: 'a.txt', versionId: 'v1' }] },
      mode: 'add',
      tags: { new: '2' },
    });

    expect(s3Mock.commandCalls(PutObjectTaggingCommand)[0]?.args[0].input).toEqual({
      Bucket: 'photos',
      Key: 'a.txt',
      VersionId: 'v1',
      Tagging: {
        TagSet: [
          { Key: 'old', Value: '1' },
          { Key: 'new', Value: '2' },
        ],
      },
    });
  });

  it('should add up the sizes of objects and folders', async () => {
    s3Mock.on(ListObjectsV2Command).resolves({
      Contents: [
        { Key: 'img/a', Size: 10 },
        { Key: 'img/b', Size: 20 },
      ],
    });

    const { body } = await run('total-size', {
      targets: { objects: [{ key: 'a.txt' }], prefixes: ['img/'] },
    });

    expect(body).toEqual({ objectCount: 3, totalSize: 35 });
  });
});
