import {
  DeleteBucketWebsiteCommand,
  GetBucketEncryptionCommand,
  GetBucketIntelligentTieringConfigurationCommand,
  GetBucketLoggingCommand,
  GetBucketTaggingCommand,
  GetBucketWebsiteCommand,
  GetObjectLockConfigurationCommand,
  PutBucketAccelerateConfigurationCommand,
  PutBucketEncryptionCommand,
  PutBucketIntelligentTieringConfigurationCommand,
  PutBucketLoggingCommand,
  PutBucketRequestPaymentCommand,
  PutBucketWebsiteCommand,
  PutObjectLockConfigurationCommand,
  S3Client,
  type TargetGrant,
} from '@aws-sdk/client-s3';
import {
  S3ControlClient,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-s3-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { awsError, callRoute, createTestS3Context, withApiErrors } from '../s3-test-context.js';
import { createPropertiesRoutes } from './routes.js';

const s3Mock = mockClient(S3Client);
const s3ControlMock = mockClient(S3ControlClient);

function put(segment: string, body: unknown) {
  const routes = withApiErrors(createPropertiesRoutes(createTestS3Context()));
  return callRoute(routes, `/buckets/photos/${segment}`, 'PUT', body);
}

const CHANGED = { status: 409, body: { error: { code: 'ChangedSinceOpened' } } };

function deleteWebsite(body: unknown) {
  const routes = withApiErrors(createPropertiesRoutes(createTestS3Context()));
  return callRoute(routes, '/buckets/photos/website', 'DELETE', body);
}

describe('S3 properties routes', () => {
  beforeEach(() => {
    s3Mock.reset();
    s3ControlMock.reset();
    s3Mock.onAnyCommand().resolves({});
    s3ControlMock.onAnyCommand().resolves({});
  });

  it('should tell suspended and bucket owner apart from a setting that was never made', async () => {
    await put('transfer-acceleration', { enabled: false });
    await put('requester-pays', { enabled: false });

    const acceleration = s3Mock.commandCalls(PutBucketAccelerateConfigurationCommand)[0];
    expect(acceleration?.args[0].input.AccelerateConfiguration).toEqual({ Status: 'Suspended' });
    const payment = s3Mock.commandCalls(PutBucketRequestPaymentCommand)[0];
    expect(payment?.args[0].input.RequestPaymentConfiguration).toEqual({ Payer: 'BucketOwner' });
  });

  it('should change only the tags that differ, through S3 Control', async () => {
    s3Mock.on(GetBucketTaggingCommand).resolves({
      TagSet: [
        { Key: 'kept', Value: '1' },
        { Key: 'changed', Value: 'old' },
        { Key: 'removed', Value: '1' },
      ],
    });

    const response = await put('tags', { tags: { kept: '1', changed: 'new', added: '' } });

    expect(response.status).toBe(204);
    const resource = { AccountId: '000000000000', ResourceArn: 'arn:aws:s3:::photos' };
    expect(s3ControlMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      ...resource,
      TagKeys: ['removed'],
    });
    expect(s3ControlMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      ...resource,
      Tags: [
        { Key: 'changed', Value: 'new' },
        { Key: 'added', Value: '' },
      ],
    });
  });

  it('should leave out the bucket key for DSSE-KMS and the key for SSE-S3', async () => {
    const input = { kmsKeyId: 'alias/photos', bucketKeyEnabled: true, isSseCBlocked: false };

    await put('encryption', { ...input, type: 'aws:kms:dsse' });
    await put('encryption', { ...input, type: 'AES256', isSseCBlocked: true });

    const rules = s3Mock
      .commandCalls(PutBucketEncryptionCommand)
      .map((call) => call.args[0].input.ServerSideEncryptionConfiguration?.Rules?.[0]);
    expect(rules).toEqual([
      {
        ApplyServerSideEncryptionByDefault: {
          SSEAlgorithm: 'aws:kms:dsse',
          KMSMasterKeyID: 'alias/photos',
        },
        BucketKeyEnabled: false,
        BlockedEncryptionTypes: { EncryptionType: ['NONE'] },
      },
      {
        ApplyServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256', KMSMasterKeyID: undefined },
        BucketKeyEnabled: true,
        BlockedEncryptionTypes: { EncryptionType: ['SSE-C'] },
      },
    ]);
  });

  it('should write partitioned log names and turn logging off with an empty status', async () => {
    const logging = { targetBucket: 'logs', targetPrefix: 'photos/', keyFormat: 'delivery-time' };

    await put('access-logging', { logging });
    await put('access-logging', { logging: null });

    const statuses = s3Mock
      .commandCalls(PutBucketLoggingCommand)
      .map((call) => call.args[0].input.BucketLoggingStatus);
    expect(statuses).toEqual([
      {
        LoggingEnabled: {
          TargetBucket: 'logs',
          TargetPrefix: 'photos/',
          TargetObjectKeyFormat: { PartitionedPrefix: { PartitionDateSource: 'DeliveryTime' } },
        },
      },
      {},
    ]);
  });

  describe('server access logging that is on', () => {
    const logging = { targetBucket: 'logs', targetPrefix: 'photos/', keyFormat: 'simple' };
    const TargetGrants: TargetGrant[] = [
      { Grantee: { Type: 'CanonicalUser', ID: 'auditor' }, Permission: 'READ' },
    ];

    beforeEach(() => {
      s3Mock.on(GetBucketLoggingCommand).resolves({
        LoggingEnabled: { TargetBucket: 'logs', TargetPrefix: 'photos/', TargetGrants },
      });
    });

    it('should keep the grants on the log objects', async () => {
      const response = await put('access-logging', {
        logging: { ...logging, targetPrefix: 'all/' },
        loaded: logging,
      });

      expect(response.status).toBe(204);
      const { input } = s3Mock.commandCalls(PutBucketLoggingCommand)[0]!.args[0];
      expect(input.BucketLoggingStatus?.LoggingEnabled).toMatchObject({
        TargetPrefix: 'all/',
        TargetGrants,
      });
    });

    it('should refuse a save from an older state', async () => {
      const response = await put('access-logging', { logging: null, loaded: null });

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      expect(s3Mock.commandCalls(PutBucketLoggingCommand)).toHaveLength(0);
    });
  });

  it('should keep the encryption settings that a request leaves out', async () => {
    s3Mock.on(GetBucketEncryptionCommand).resolves({
      ServerSideEncryptionConfiguration: {
        Rules: [
          {
            ApplyServerSideEncryptionByDefault: {
              SSEAlgorithm: 'aws:kms',
              KMSMasterKeyID: 'alias/photos',
            },
            BucketKeyEnabled: false,
            BlockedEncryptionTypes: { EncryptionType: ['SSE-C'] },
          },
        ],
      },
    });

    const response = await put('encryption', { bucketKeyEnabled: true });
    const empty = await put('encryption', {});

    expect([response.status, empty.status]).toEqual([204, 400]);
    const { input } = s3Mock.commandCalls(PutBucketEncryptionCommand)[0]!.args[0];
    expect(input.ServerSideEncryptionConfiguration?.Rules).toEqual([
      {
        ApplyServerSideEncryptionByDefault: {
          SSEAlgorithm: 'aws:kms',
          KMSMasterKeyID: 'alias/photos',
        },
        BucketKeyEnabled: true,
        BlockedEncryptionTypes: { EncryptionType: ['SSE-C'] },
      },
    ]);
  });

  it('should not shorten a default retention that was extended since the page was opened', async () => {
    const storeDays = (days: number) =>
      s3Mock.on(GetObjectLockConfigurationCommand).resolves({
        ObjectLockConfiguration: {
          ObjectLockEnabled: 'Enabled',
          Rule: { DefaultRetention: { Mode: 'GOVERNANCE', Days: days } },
        },
      });
    storeDays(365);
    const loaded = { mode: 'GOVERNANCE', period: 30, unit: 'days' };
    const body = { defaultRetention: { ...loaded, period: 31 }, loaded };

    const outdated = await put('object-lock', body);
    const putsBefore = s3Mock.commandCalls(PutObjectLockConfigurationCommand).length;
    storeDays(30);
    const current = await put('object-lock', body);

    expect(outdated).toMatchObject(CHANGED);
    expect(putsBefore).toBe(0);
    expect(current.status).toBe(204);
  });

  it('should enable Object Lock on a bucket that never had it', async () => {
    s3Mock
      .on(GetObjectLockConfigurationCommand)
      .rejects(awsError('ObjectLockConfigurationNotFoundError', 404));

    const response = await put('object-lock', { defaultRetention: null, loaded: null });

    expect(response.status).toBe(204);
  });

  it('should not replace or delete a website that was changed since the page was opened', async () => {
    const website = {
      hostingType: 'host',
      indexDocument: 'index.html',
      errorDocument: null,
      redirectionRules: [],
    };
    s3Mock.on(GetBucketWebsiteCommand).resolves({ IndexDocument: { Suffix: 'home.html' } });
    const loaded = { ...website, endpoint: 'https://127.0.0.1:9297/_aws/s3-website/photos/' };

    const outdatedPut = await put('website', { ...website, loaded });
    const outdatedDelete = await deleteWebsite({ loaded: null });
    const callsBefore = [PutBucketWebsiteCommand, DeleteBucketWebsiteCommand].map(
      (command) => s3Mock.commandCalls(command as typeof PutBucketWebsiteCommand).length,
    );
    const current = { ...loaded, indexDocument: 'home.html' };
    const saved = await put('website', { ...website, loaded: current });
    const deleted = await deleteWebsite({ loaded: current });

    expect(outdatedPut).toMatchObject(CHANGED);
    expect(outdatedDelete).toMatchObject(CHANGED);
    expect(callsBefore).toEqual([0, 0]);
    expect([saved.status, deleted.status]).toEqual([204, 204]);
  });

  it('should send the default retention in days or years, or none', async () => {
    await put('object-lock', {
      defaultRetention: { mode: 'COMPLIANCE', period: 30, unit: 'days' },
    });
    await put('object-lock', { defaultRetention: null });

    const rules = s3Mock
      .commandCalls(PutObjectLockConfigurationCommand)
      .map((call) => call.args[0].input.ObjectLockConfiguration?.Rule);
    expect(rules).toEqual([
      { DefaultRetention: { Mode: 'COMPLIANCE', Days: 30, Years: undefined } },
      undefined,
    ]);
  });

  it('should build both kinds of static website', async () => {
    await put('website', {
      hostingType: 'host',
      indexDocument: 'index.html',
      errorDocument: null,
      redirectionRules: [{ Redirect: { ReplaceKeyWith: 'home.html' } }],
    });
    await put('website', { hostingType: 'redirect', hostName: 'example.com', protocol: 'https' });

    const websites = s3Mock
      .commandCalls(PutBucketWebsiteCommand)
      .map((call) => call.args[0].input.WebsiteConfiguration);
    expect(websites).toEqual([
      {
        IndexDocument: { Suffix: 'index.html' },
        ErrorDocument: undefined,
        RoutingRules: [{ Redirect: { ReplaceKeyWith: 'home.html' } }],
      },
      { RedirectAllRequestsTo: { HostName: 'example.com', Protocol: 'https' } },
    ]);
  });

  it('should wrap the filter in And only for more than one condition', async () => {
    const input = {
      name: 'old-photos',
      enabled: true,
      archiveAccessDays: 90,
      deepArchiveAccessDays: null,
    };

    await put('archive-configurations', { ...input, filter: { prefix: 'a/' } });
    await put('archive-configurations', { ...input, filter: { prefix: 'a/', tags: { k: 'v' } } });
    await put('archive-configurations', { ...input, filter: {} });

    const configurations = s3Mock
      .commandCalls(PutBucketIntelligentTieringConfigurationCommand)
      .map((call) => call.args[0].input.IntelligentTieringConfiguration);
    expect(configurations.map((configuration) => configuration?.Filter)).toEqual([
      { Prefix: 'a/' },
      { And: { Prefix: 'a/', Tags: [{ Key: 'k', Value: 'v' }] } },
      undefined,
    ]);
    expect(configurations[0]?.Tierings).toEqual([{ AccessTier: 'ARCHIVE_ACCESS', Days: 90 }]);
  });

  it('should not replace an archive configuration that the page did not know', async () => {
    s3Mock.on(GetBucketIntelligentTieringConfigurationCommand).resolves({
      IntelligentTieringConfiguration: {
        Id: 'old-photos',
        Status: 'Enabled',
        Tierings: [{ AccessTier: 'ARCHIVE_ACCESS', Days: 120 }],
      },
    });
    const opened = {
      name: 'old-photos',
      enabled: true,
      filter: { prefix: '', tags: {} },
      archiveAccessDays: 90,
      deepArchiveAccessDays: null,
    };

    const created = await put('archive-configurations', { ...opened, loaded: null });
    const edited = await put('archive-configurations', { ...opened, loaded: opened });
    const current = { ...opened, archiveAccessDays: 120 };
    const saved = await put('archive-configurations', { ...opened, loaded: current });

    expect([created.status, edited.status, saved.status]).toEqual([409, 409, 204]);
    expect(created.body).toMatchObject({ error: { code: 'ConfigurationAlreadyExists' } });
    expect(edited.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
    expect(s3Mock.commandCalls(PutBucketIntelligentTieringConfigurationCommand)).toHaveLength(1);
  });

  it('should refuse an archive configuration without a tier', async () => {
    const response = await put('archive-configurations', {
      name: 'nothing',
      enabled: true,
      filter: {},
      archiveAccessDays: null,
      deepArchiveAccessDays: null,
    });

    expect(response.status).toBe(400);
  });
});
