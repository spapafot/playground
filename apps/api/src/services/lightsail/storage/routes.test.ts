import {
  CreateBucketCommand,
  CreateBucketAccessKeyCommand,
  CreateDiskCommand,
  CreateDiskFromSnapshotCommand,
  DeleteBucketCommand,
  DeleteDiskCommand,
  DetachDiskCommand,
  GetBucketsCommand,
  GetDiskCommand,
  LightsailClient,
  SetResourceAccessForBucketCommand,
  UpdateBucketBundleCommand,
  UpdateBucketCommand,
} from '@aws-sdk/client-lightsail';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestLightsailContext,
  lightsailError,
  withApiErrors,
} from '../lightsail-test-context.js';
import { createStorageRoutes } from './routes.js';

const lightsailMock = mockClient(LightsailClient);
const s3Mock = mockClient(S3Client);
const BUCKET = 'lc-ls-st-bucket';

function routes() {
  return withApiErrors(createStorageRoutes(createTestLightsailContext()));
}

describe('Lightsail storage routes', () => {
  beforeEach(() => {
    lightsailMock.reset();
    s3Mock.reset();
    lightsailMock
      .on(GetDiskCommand)
      .resolves({ disk: { name: 'lc-ls-st-disk', state: 'pending' } });
  });

  describe('POST /disks', () => {
    it('should create an empty disk and answer 201 with it', async () => {
      // Arrange
      lightsailMock.on(CreateDiskCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/disks', 'POST', {
        diskName: 'lc-ls-st-disk',
        availabilityZone: 'us-east-1a',
        sizeInGb: 8,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ disk: { name: 'lc-ls-st-disk', state: 'pending' } });
      expect(lightsailMock.commandCalls(CreateDiskFromSnapshotCommand)).toHaveLength(0);
    });

    it('should create from a snapshot when diskSnapshotName is given', async () => {
      // Arrange
      lightsailMock.on(CreateDiskFromSnapshotCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/disks', 'POST', {
        diskName: 'lc-ls-st-disk',
        availabilityZone: 'us-east-1c',
        sizeInGb: 64,
        diskSnapshotName: 'lc-ls-st-snap',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(
        lightsailMock.commandCalls(CreateDiskFromSnapshotCommand)[0]?.args[0].input,
      ).toMatchObject({ diskSnapshotName: 'lc-ls-st-snap', sizeInGb: 64 });
    });

    it.each([
      ['a zone of another Region', { availabilityZone: 'eu-west-1a', sizeInGb: 8 }],
      ['a size below 8 GB', { availabilityZone: 'us-east-1a', sizeInGb: 4 }],
      ['a size above 16,384 GB', { availabilityZone: 'us-east-1a', sizeInGb: 16_385 }],
      ['a fractional size', { availabilityZone: 'us-east-1a', sizeInGb: 8.5 }],
    ])('should refuse %s before calling the emulator', async (_case, fields) => {
      // Act
      const response = await callRoute(routes(), '/disks', 'POST', {
        diskName: 'lc-ls-st-disk',
        ...fields,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(lightsailMock.commandCalls(CreateDiskCommand)).toHaveLength(0);
    });
  });

  describe('disk state conflicts', () => {
    it('should answer 409 with the emulator message when an attached disk is deleted', async () => {
      // Arrange
      const message =
        "You can't perform this operation because the disk is still attached to a Lightsail instance: lc-ls-st-web.";
      lightsailMock
        .on(DeleteDiskCommand)
        .rejects(lightsailError('OperationFailureException', message));

      // Act
      const response = await callRoute(routes(), '/disks/lc-ls-st-disk', 'DELETE');

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { message } });
    });

    it('should answer 409 when the instance still runs on detach', async () => {
      // Arrange
      lightsailMock
        .on(DetachDiskCommand)
        .rejects(lightsailError('OperationFailureException', "You can't detach this disk"));

      // Act
      const response = await callRoute(routes(), '/disks/lc-ls-st-disk/detach', 'POST');

      // Assert
      expect(response.status).toBe(409);
    });
  });

  describe('POST /buckets', () => {
    it('should create a bucket and answer 201 with it', async () => {
      // Arrange
      lightsailMock.on(CreateBucketCommand).resolves({
        bucket: { name: BUCKET, bundleId: 'small_1_0', objectVersioning: 'Enabled' },
      });

      // Act
      const response = await callRoute(routes(), '/buckets', 'POST', {
        bucketName: BUCKET,
        bundleId: 'small_1_0',
        enableObjectVersioning: true,
        tags: [{ key: 'only' }],
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        bucket: { name: BUCKET, objectVersioning: 'Enabled' },
      });
      expect(lightsailMock.commandCalls(CreateBucketCommand)[0]?.args[0].input).toEqual({
        bucketName: BUCKET,
        bundleId: 'small_1_0',
        enableObjectVersioning: true,
        tags: [{ key: 'only' }],
      });
    });

    it.each(['Bucket-1', 'ab', '-bucket', 'bucket_1'])(
      'should refuse the bucket name "%s"',
      async (bucketName) => {
        // Act
        const response = await callRoute(routes(), '/buckets', 'POST', {
          bucketName,
          bundleId: 'small_1_0',
        });

        // Assert
        expect(response.status).toBe(400);
        expect(lightsailMock.commandCalls(CreateBucketCommand)).toHaveLength(0);
      },
    );

    it('should answer 409 for a name another bucket uses', async () => {
      // Arrange
      lightsailMock
        .on(CreateBucketCommand)
        .rejects(
          lightsailError(
            'InvalidInputException',
            `bucketName '${BUCKET}' is already in use by a bucket; a bucket name must be unique`,
          ),
        );

      // Act
      const response = await callRoute(routes(), '/buckets', 'POST', {
        bucketName: BUCKET,
        bundleId: 'small_1_0',
      });

      // Assert
      expect(response.status).toBe(409);
    });
  });

  describe('bucket details and changes', () => {
    it('should answer 404 for a missing bucket', async () => {
      // Arrange
      lightsailMock
        .on(GetBucketsCommand)
        .rejects(lightsailError('NotFoundException', `The specified resource ${BUCKET} ...`));

      // Act
      const response = await callRoute(routes(), `/buckets/${BUCKET}`);

      // Assert
      expect(response.status).toBe(404);
    });

    it('should force the delete only when asked', async () => {
      // Arrange
      lightsailMock.on(DeleteBucketCommand).resolves({});

      // Act
      const plain = await callRoute(routes(), `/buckets/${BUCKET}`, 'DELETE');
      const forced = await callRoute(routes(), `/buckets/${BUCKET}?forceDelete=true`, 'DELETE');

      // Assert
      expect([plain.status, forced.status]).toEqual([204, 204]);
      expect(
        lightsailMock.commandCalls(DeleteBucketCommand).map((call) => call.args[0].input),
      ).toEqual([
        { bucketName: BUCKET, forceDelete: undefined },
        { bucketName: BUCKET, forceDelete: true },
      ]);
    });

    it('should save public read access and versioning together', async () => {
      // Arrange
      lightsailMock.on(UpdateBucketCommand).resolves({});

      // Act
      const response = await callRoute(routes(), `/buckets/${BUCKET}`, 'PATCH', {
        accessRules: { getObject: 'public', allowPublicOverrides: false },
        versioning: 'Enabled',
      });

      // Assert
      expect(response.status).toBe(204);
      expect(lightsailMock.commandCalls(UpdateBucketCommand)[0]?.args[0].input).toEqual({
        bucketName: BUCKET,
        accessRules: { getObject: 'public', allowPublicOverrides: false },
        versioning: 'Enabled',
        readonlyAccessAccounts: undefined,
      });
    });

    it('should refuse the switch for public objects when somebody made the bucket public', async () => {
      // Arrange
      lightsailMock.on(GetBucketsCommand).resolves({
        buckets: [{ name: BUCKET, accessRules: { getObject: 'public' } }],
      });

      // Act
      const response = await callRoute(routes(), `/buckets/${BUCKET}`, 'PATCH', {
        accessRules: { allowPublicOverrides: true },
        loaded: { accessRules: { getObject: 'private', allowPublicOverrides: false } },
      });

      // Assert
      expect(response.status).toBe(409);
      expect(lightsailMock.commandCalls(UpdateBucketCommand)).toHaveLength(0);
    });

    it('should add an account and keep those that were added and removed elsewhere', async () => {
      // Arrange
      lightsailMock.on(GetBucketsCommand).resolves({
        buckets: [{ name: BUCKET, readonlyAccessAccounts: ['222222222222', '333333333333'] }],
      });
      lightsailMock.on(UpdateBucketCommand).resolves({});

      // Act: 111111111111 was removed and 333333333333 added since the page was opened
      const response = await callRoute(routes(), `/buckets/${BUCKET}`, 'PATCH', {
        readonlyAccessAccounts: ['111111111111', '222222222222', '444444444444'],
        loaded: { readonlyAccessAccounts: ['111111111111', '222222222222'] },
      });

      // Assert
      expect(response.status).toBe(204);
      expect(lightsailMock.commandCalls(UpdateBucketCommand)[0]?.args[0].input).toEqual({
        bucketName: BUCKET,
        readonlyAccessAccounts: ['222222222222', '333333333333', '444444444444'],
      });
    });

    it('should save access logging and CORS rules only from the state that is stored', async () => {
      // Arrange
      const rule = { allowedMethods: ['GET'], allowedOrigins: ['*'] };
      const accessLogConfig = { enabled: true, destination: 'logs', prefix: 'a/' };
      lightsailMock.on(GetBucketsCommand).resolves({
        buckets: [{ name: BUCKET, accessLogConfig, cors: { rules: [rule] } }],
      });
      lightsailMock.on(UpdateBucketCommand).resolves({});
      const patch = async (body: unknown) =>
        (await callRoute(routes(), `/buckets/${BUCKET}`, 'PATCH', body)).status;

      // Act
      const statuses = [
        await patch({ accessLogConfig: { enabled: false }, loaded: { accessLogConfig } }),
        await patch({ corsRules: [], loaded: { corsRules: [rule] } }),
        await patch({
          accessLogConfig: { enabled: false },
          loaded: { accessLogConfig: { ...accessLogConfig, prefix: null } },
        }),
        await patch({ corsRules: [rule], loaded: { corsRules: [] } }),
      ];

      // Assert
      expect(statuses).toEqual([204, 204, 409, 409]);
      const sent = lightsailMock
        .commandCalls(UpdateBucketCommand)
        .map((call) => call.args[0].input);
      expect(sent).toEqual([
        { bucketName: BUCKET, accessLogConfig: { enabled: false } },
        { bucketName: BUCKET, cors: { rules: [] } },
      ]);
    });

    it('should say in plain words that the bucket for the logs is gone', async () => {
      // Arrange
      lightsailMock.on(GetBucketsCommand).resolves({ buckets: [{ name: BUCKET }] });

      // Act
      const response = await callRoute(routes(), `/buckets/${BUCKET}`, 'PATCH', {
        accessLogConfig: { enabled: true, destination: 'logs' },
      });

      // Assert
      expect(response.status).toBe(409);
      expect(JSON.stringify(response.body)).toContain('The bucket logs no longer exists.');
      expect(lightsailMock.commandCalls(UpdateBucketCommand)).toHaveLength(0);
    });

    it.each([
      ['no change', {}],
      ['only the accounts that the page showed', { loaded: { readonlyAccessAccounts: [] } }],
      ['an account ID that is not 12 digits', { readonlyAccessAccounts: ['1234'] }],
      ['an account listed twice', { readonlyAccessAccounts: ['111122223333', '111122223333'] }],
      ['NeverEnabled versioning', { versioning: 'NeverEnabled' }],
      ['access logging without a destination', { accessLogConfig: { enabled: true } }],
      [
        'a CORS rule with a field of S3',
        { corsRules: [{ allowedMethods: ['GET'], allowedOrigins: ['*'], MaxAgeSeconds: 5 }] },
      ],
    ])('should refuse %s', async (_case, body) => {
      // Act
      const response = await callRoute(routes(), `/buckets/${BUCKET}`, 'PATCH', body);

      // Assert
      expect(response.status).toBe(400);
      expect(lightsailMock.commandCalls(UpdateBucketCommand)).toHaveLength(0);
    });

    it('should change the plan', async () => {
      // Arrange
      lightsailMock.on(UpdateBucketBundleCommand).resolves({});

      // Act
      const response = await callRoute(routes(), `/buckets/${BUCKET}/bundle`, 'PUT', {
        bundleId: 'medium_1_0',
      });

      // Assert
      expect(response.status).toBe(204);
      expect(lightsailMock.commandCalls(UpdateBucketBundleCommand)[0]?.args[0].input).toEqual({
        bucketName: BUCKET,
        bundleId: 'medium_1_0',
      });
    });

    it('should grant an instance access to the bucket', async () => {
      // Arrange
      lightsailMock.on(SetResourceAccessForBucketCommand).resolves({});

      // Act
      const response = await callRoute(routes(), `/buckets/${BUCKET}/resource-access`, 'PUT', {
        resourceName: 'lc-ls-st-web',
        access: 'allow',
      });

      // Assert
      expect(response.status).toBe(204);
    });

    it('should answer a new access key with its secret and keep it out of caches', async () => {
      // Arrange
      lightsailMock.on(CreateBucketAccessKeyCommand).resolves({
        accessKey: { accessKeyId: 'EMULATORAK1', secretAccessKey: 'secret', status: 'Active' },
      });

      // Act
      const response = await callRoute(routes(), `/buckets/${BUCKET}/access-keys`, 'POST');

      // Assert
      expect(response.status).toBe(201);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(response.body).toMatchObject({ accessKey: { secretAccessKey: 'secret' } });
    });

    it('should refuse an unknown metric range', async () => {
      // Act
      const response = await callRoute(routes(), `/buckets/${BUCKET}/metrics?range=2y`);

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('bucket objects', () => {
    it('should upload the raw body with its content type', async () => {
      // Arrange
      s3Mock.on(PutObjectCommand).resolves({});

      // Act
      const response = await routes().request(
        `/buckets/${BUCKET}/objects?key=${encodeURIComponent('docs/hello.txt')}`,
        { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: 'hello world' },
      );

      // Assert
      expect(response.status).toBe(201);
      expect(await response.json()).toEqual({ key: 'docs/hello.txt' });
      expect(s3Mock.commandCalls(PutObjectCommand)[0]?.args[0].input).toMatchObject({
        Bucket: BUCKET,
        Key: 'docs/hello.txt',
        ContentType: 'text/plain',
      });
    });

    it('should download an object as an attachment in a sandbox', async () => {
      // Arrange
      s3Mock.on(GetObjectCommand).resolves({
        Body: { transformToWebStream: () => new Blob(['hello world']).stream() },
        ContentType: 'text/plain',
        ContentLength: 11,
      } as never);

      // Act
      const response = await routes().request(
        `/buckets/${BUCKET}/objects/download?key=${encodeURIComponent('docs/hello.txt')}`,
      );

      // Assert
      expect(response.status).toBe(200);
      expect(await response.text()).toBe('hello world');
      expect(response.headers.get('Content-Disposition')).toBe(
        "attachment; filename*=UTF-8''hello.txt",
      );
      expect(response.headers.get('Content-Security-Policy')).toBe('sandbox');
    });

    it('should create a folder inside the given prefix', async () => {
      // Arrange
      s3Mock.on(PutObjectCommand).resolves({});

      // Act
      const response = await callRoute(routes(), `/buckets/${BUCKET}/folders`, 'POST', {
        prefix: 'docs/',
        folderName: 'drafts',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({ key: 'docs/drafts/' });
    });

    it.each([
      ['a folder name with a slash', { folderName: 'a/b' }],
      ['a prefix without the trailing slash', { prefix: 'docs', folderName: 'drafts' }],
    ])('should refuse %s', async (_case, body) => {
      // Act
      const response = await callRoute(routes(), `/buckets/${BUCKET}/folders`, 'POST', body);

      // Assert
      expect(response.status).toBe(400);
    });

    it('should refuse a delete that names nothing', async () => {
      // Act
      const response = await callRoute(routes(), `/buckets/${BUCKET}/objects`, 'DELETE', {
        keys: [],
      });

      // Assert
      expect(response.status).toBe(400);
    });
  });
});
