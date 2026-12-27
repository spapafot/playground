import {
  type Bucket,
  CreateBucketAccessKeyCommand,
  GetBucketMetricDataCommand,
  GetBucketsCommand,
  LightsailClient,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestLightsailContext } from '../lightsail-test-context.js';
import {
  createBucketAccessKey,
  getBucket,
  getBucketMetrics,
  toBucketAccessKey,
  toBucketSummary,
  toMetricPoints,
} from './buckets-service.js';
import { metricWindow } from './metric-ranges.js';

const lightsailMock = mockClient(LightsailClient);
const context = createTestLightsailContext();

const BUCKET: Bucket = {
  resourceType: 'Bucket',
  accessRules: { getObject: 'public', allowPublicOverrides: true },
  arn: 'arn:aws:lightsail:us-east-1:000000000000:Bucket/507373bb',
  bundleId: 'small_1_0',
  createdAt: new Date('2026-11-21T13:56:21.163Z'),
  url: 'https://127.0.0.1:9297/lc-ls-st-bucket',
  location: { availabilityZone: 'all', regionName: 'us-east-1' },
  name: 'lc-ls-st-bucket',
  tags: [{ key: 'only' }],
  objectVersioning: 'Suspended',
  ableToUpdateBundle: false,
  readonlyAccessAccounts: ['111122223333'],
  resourcesReceivingAccess: [{ name: 'lc-ls-st-web', resourceType: 'Instance' }],
  state: { code: 'OK' },
  accessLogConfig: { enabled: false },
};

describe('Lightsail buckets service', () => {
  beforeEach(() => {
    lightsailMock.reset();
  });

  describe('toBucketSummary', () => {
    it('should map the access rules, versioning and connected instances', () => {
      // Act
      const summary = toBucketSummary(BUCKET, 'us-east-1');

      // Assert
      expect(summary).toEqual({
        name: 'lc-ls-st-bucket',
        arn: BUCKET.arn,
        createdAt: '2026-11-21T13:56:21.163Z',
        location: { regionName: 'us-east-1', availabilityZone: 'all' },
        url: 'https://127.0.0.1:9297/lc-ls-st-bucket',
        bundleId: 'small_1_0',
        ableToUpdateBundle: false,
        state: 'OK',
        stateMessage: null,
        objectVersioning: 'Suspended',
        accessRules: { getObject: 'public', allowPublicOverrides: true },
        readonlyAccessAccounts: ['111122223333'],
        resourcesReceivingAccess: [{ name: 'lc-ls-st-web', resourceType: 'Instance' }],
        accessLogConfig: { enabled: false, destination: null, prefix: null },
        tags: [{ key: 'only', value: null }],
      });
    });

    it('should treat a bucket without rules or versioning as private and never versioned', () => {
      // Act
      const summary = toBucketSummary({ name: 'lc-ls-st-bucket' }, 'us-east-1');

      // Assert
      expect(summary).toMatchObject({
        accessRules: { getObject: 'private', allowPublicOverrides: false },
        objectVersioning: 'NeverEnabled',
        ableToUpdateBundle: false,
        resourcesReceivingAccess: [],
        state: 'Unknown',
      });
    });
  });

  describe('getBucket', () => {
    it('should read the one bucket with its connected resources', async () => {
      // Arrange
      lightsailMock.on(GetBucketsCommand).resolves({ buckets: [BUCKET] });

      // Act
      const bucket = await getBucket(context, 'lc-ls-st-bucket');

      // Assert
      expect(bucket.resourcesReceivingAccess).toEqual([
        { name: 'lc-ls-st-web', resourceType: 'Instance' },
      ]);
      expect(lightsailMock.commandCalls(GetBucketsCommand)[0]?.args[0].input).toEqual({
        bucketName: 'lc-ls-st-bucket',
        includeConnectedResources: true,
        includeCors: true,
      });
    });
  });

  describe('access keys', () => {
    it('should leave out the emulator\'s "N/A" last-used values', () => {
      // Act
      const accessKey = toBucketAccessKey({
        accessKeyId: 'EMULATORAKR6X2OPIGQ4',
        status: 'Active',
        createdAt: new Date('2026-11-21T13:56:21.223Z'),
        lastUsed: { region: 'N/A', serviceName: 'N/A' },
      });

      // Assert
      expect(accessKey).toEqual({
        accessKeyId: 'EMULATORAKR6X2OPIGQ4',
        status: 'Active',
        createdAt: '2026-11-21T13:56:21.223Z',
        lastUsedAt: null,
        lastUsedRegion: null,
        lastUsedService: null,
      });
    });

    it('should answer the secret of a new key', async () => {
      // Arrange
      lightsailMock.on(CreateBucketAccessKeyCommand).resolves({
        accessKey: {
          accessKeyId: 'EMULATORAKR6X2OPIGQ4',
          secretAccessKey: 'wHL8qYlEixh/secret',
          status: 'Active',
        },
      });

      // Act
      const accessKey = await createBucketAccessKey(context, 'lc-ls-st-bucket');

      // Assert
      expect(accessKey).toMatchObject({
        accessKeyId: 'EMULATORAKR6X2OPIGQ4',
        secretAccessKey: 'wHL8qYlEixh/secret',
      });
    });
  });

  describe('metrics', () => {
    it('should sort the points and graph the average', () => {
      // Act
      const points = toMetricPoints([
        { timestamp: new Date('2026-11-21T14:00:00Z'), average: 3, maximum: 4 },
        { timestamp: new Date('2026-11-21T13:00:00Z'), average: 1 },
        { average: 9 },
      ]);

      // Assert
      expect(points).toEqual([
        { timestamp: '2026-11-21T13:00:00.000Z', value: 1 },
        { timestamp: '2026-11-21T14:00:00.000Z', value: 3 },
      ]);
    });

    it('should read both metrics with their own units over the window', async () => {
      // Arrange
      lightsailMock
        .on(GetBucketMetricDataCommand, { metricName: 'BucketSizeBytes' })
        .resolves({ metricData: [{ timestamp: new Date('2026-11-21T14:02:00Z'), average: 11 }] })
        .on(GetBucketMetricDataCommand, { metricName: 'NumberOfObjects' })
        .resolves({ metricData: [{ timestamp: new Date('2026-11-21T14:02:00Z'), average: 2 }] });
      const window = metricWindow('1h', new Date('2026-11-21T14:02:30Z'));

      // Act
      const series = await getBucketMetrics(context, 'lc-ls-st-bucket', window);

      // Assert
      expect(series).toEqual([
        {
          id: 'bucketSize',
          label: 'Bucket size',
          points: [{ timestamp: '2026-11-21T14:02:00.000Z', value: 11 }],
        },
        {
          id: 'numberOfObjects',
          label: 'Number of objects',
          points: [{ timestamp: '2026-11-21T14:02:00.000Z', value: 2 }],
        },
      ]);
      const inputs = lightsailMock
        .commandCalls(GetBucketMetricDataCommand)
        .map((call) => call.args[0].input);
      expect(inputs).toContainEqual({
        bucketName: 'lc-ls-st-bucket',
        metricName: 'BucketSizeBytes',
        startTime: new Date('2026-11-21T13:02:30Z'),
        endTime: new Date('2026-11-21T14:02:30Z'),
        period: 60,
        statistics: ['Average'],
        unit: 'Bytes',
      });
      expect(inputs.find((input) => input.metricName === 'NumberOfObjects')?.unit).toBe('Count');
    });
  });
});
