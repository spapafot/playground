import { CreateRoleCommand, DeleteRoleCommand, IAMClient } from '@aws-sdk/client-iam';
import {
  DeleteBucketLifecycleCommand,
  GetBucketLifecycleConfigurationCommand,
  GetBucketReplicationCommand,
  type LifecycleRule,
  ListBucketInventoryConfigurationsCommand,
  PutBucketInventoryConfigurationCommand,
  PutBucketLifecycleConfigurationCommand,
  PutBucketReplicationCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { awsError, callRoute, createTestS3Context, withApiErrors } from '../s3-test-context.js';
import { createManagementRoutes } from './routes.js';

const ROLE_ARN = 'arn:aws:iam::000000000000:role/replicate';
const DATE_RULE: LifecycleRule = {
  ID: 'year end',
  Status: 'Enabled',
  Filter: { Prefix: 'old/' },
  Expiration: { Date: new Date('2027-01-01T00:00:00Z') },
};
const LIFECYCLE_RULE = {
  name: 'logs',
  enabled: true,
  filter: { prefix: 'logs/', tags: {}, minObjectSize: null, maxObjectSize: null },
  transitions: [{ days: 30, storageClass: 'STANDARD_IA' }],
  expirationDays: 365,
  deletesExpiredDeleteMarkers: false,
  noncurrentTransitions: [],
  noncurrentExpiration: { days: 10, newerVersions: 3 },
  abortIncompleteUploadsDays: null,
};
const REPLICATION_RULE = {
  name: 'copy all',
  enabled: true,
  priority: 1,
  filter: { prefix: '', tags: {} },
  destinationBucket: 'replicas',
  storageClass: null,
  replicaKmsKeyId: null,
  replicationTimeControl: false,
  metrics: false,
  deleteMarkers: true,
  replicaModifications: false,
};

const s3 = mockClient(S3Client);
const iam = mockClient(IAMClient);
const routes = withApiErrors(createManagementRoutes(createTestS3Context()));

describe('S3 management routes', () => {
  beforeEach(() => {
    s3.reset();
    iam.reset();
    s3.on(GetBucketLifecycleConfigurationCommand).rejects(
      awsError('NoSuchLifecycleConfiguration', 404),
    );
    s3.on(GetBucketReplicationCommand).rejects(
      awsError('ReplicationConfigurationNotFoundError', 404),
    );
  });

  it('should answer with empty lists when nothing is configured', async () => {
    s3.on(ListBucketInventoryConfigurationsCommand).resolves({});

    const { body } = await callRoute(routes, '/buckets/b/management');

    expect(body).toEqual({
      lifecycle: {
        status: 'ok',
        value: { transitionMinimumSize: 'all_storage_classes_128K', rules: [] },
      },
      replication: { status: 'ok', value: { roleArn: '', rules: [] } },
      inventory: { status: 'ok', value: [] },
    });
  });

  describe('lifecycle rules', () => {
    it('should add a rule and send the existing rules back unchanged', async () => {
      s3.on(GetBucketLifecycleConfigurationCommand).resolves({
        Rules: [DATE_RULE],
        TransitionDefaultMinimumObjectSize: 'varies_by_storage_class',
      });

      const { status } = await callRoute(
        routes,
        '/buckets/b/lifecycle-rules',
        'POST',
        LIFECYCLE_RULE,
      );

      expect(status).toBe(201);
      const { input } = s3.commandCalls(PutBucketLifecycleConfigurationCommand)[0]!.args[0];
      expect(input.TransitionDefaultMinimumObjectSize).toBe('varies_by_storage_class');
      expect(input.LifecycleConfiguration?.Rules).toEqual([
        DATE_RULE,
        expect.objectContaining({
          ID: 'logs',
          Status: 'Enabled',
          Filter: expect.objectContaining({ Prefix: 'logs/' }),
          Transitions: [{ Days: 30, StorageClass: 'STANDARD_IA' }],
          Expiration: { Days: 365 },
          NoncurrentVersionExpiration: { NoncurrentDays: 10, NewerNoncurrentVersions: 3 },
        }),
      ]);
    });

    it('should combine a prefix, tags and sizes into one filter', async () => {
      await callRoute(routes, '/buckets/b/lifecycle-rules', 'POST', {
        ...LIFECYCLE_RULE,
        filter: { prefix: 'a/', tags: { k: 'v' }, minObjectSize: 10, maxObjectSize: null },
      });

      const { input } = s3.commandCalls(PutBucketLifecycleConfigurationCommand)[0]!.args[0];
      expect(input.LifecycleConfiguration?.Rules?.[0]?.Filter).toEqual({
        And: { Prefix: 'a/', Tags: [{ Key: 'k', Value: 'v' }], ObjectSizeGreaterThan: 10 },
      });
    });

    it('should mark a rule that acts on a fixed date', async () => {
      s3.on(GetBucketLifecycleConfigurationCommand).resolves({ Rules: [DATE_RULE] });

      const { body } = await callRoute(routes, '/buckets/b/management');

      expect(body).toMatchObject({
        lifecycle: { value: { rules: [{ name: 'year end', usesDates: true }] } },
      });
    });

    it('should refuse a name that another rule has', async () => {
      s3.on(GetBucketLifecycleConfigurationCommand).resolves({
        Rules: [{ ...DATE_RULE, ID: 'logs' }],
      });

      const { status } = await callRoute(
        routes,
        '/buckets/b/lifecycle-rules',
        'POST',
        LIFECYCLE_RULE,
      );

      expect(status).toBe(409);
      expect(s3.commandCalls(PutBucketLifecycleConfigurationCommand)).toHaveLength(0);
    });

    it('should delete the whole configuration with its last rule', async () => {
      s3.on(GetBucketLifecycleConfigurationCommand).resolves({ Rules: [DATE_RULE] });

      const { status } = await callRoute(routes, '/buckets/b/lifecycle-rules', 'DELETE', {
        names: ['year end'],
      });

      expect(status).toBe(204);
      expect(s3.commandCalls(DeleteBucketLifecycleCommand)).toHaveLength(1);
      expect(s3.commandCalls(PutBucketLifecycleConfigurationCommand)).toHaveLength(0);
    });

    it('should refuse the default minimum size of a bucket without rules', async () => {
      const response = await callRoute(routes, '/buckets/b/transition-minimum-size', 'PUT', {
        transitionMinimumSize: 'varies_by_storage_class',
      });

      expect(response.status).toBe(400);
      expect((response.body as { error: { message: string } }).error.message).toMatch(
        /Create a lifecycle rule first/,
      );
      expect(s3.commandCalls(DeleteBucketLifecycleCommand)).toHaveLength(0);
    });

    it('should answer 404 when the rule to disable is gone', async () => {
      const { status } = await callRoute(routes, '/buckets/b/lifecycle-rules/x/status', 'PUT', {
        enabled: false,
      });

      expect(status).toBe(404);
    });
  });

  describe('replication rules', () => {
    it('should save a rule under an existing role', async () => {
      const { status } = await callRoute(routes, '/buckets/b/replication-rules', 'POST', {
        rule: REPLICATION_RULE,
        role: { mode: 'existing', roleArn: ROLE_ARN },
      });

      expect(status).toBe(201);
      const { input } = s3.commandCalls(PutBucketReplicationCommand)[0]!.args[0];
      expect(input.ReplicationConfiguration).toMatchObject({
        Role: ROLE_ARN,
        Rules: [
          {
            ID: 'copy all',
            Priority: 1,
            Filter: { Prefix: '' },
            DeleteMarkerReplication: { Status: 'Enabled' },
            Destination: { Bucket: 'arn:aws:s3:::replicas' },
          },
        ],
      });
      expect(iam.commandCalls(CreateRoleCommand)).toHaveLength(0);
    });

    it('should delete the role it created when S3 refuses the rule', async () => {
      iam.on(CreateRoleCommand).resolves({
        Role: {
          RoleName: 'replicate',
          Arn: ROLE_ARN,
          Path: '/',
          RoleId: 'id',
          CreateDate: new Date(),
        },
      });
      s3.on(PutBucketReplicationCommand).rejects(awsError('InvalidRequest', 400));

      const { status } = await callRoute(routes, '/buckets/b/replication-rules', 'POST', {
        rule: REPLICATION_RULE,
        role: { mode: 'new', roleName: 'replicate' },
      });

      expect(status).toBe(400);
      expect(iam.commandCalls(DeleteRoleCommand)).toHaveLength(1);
    });

    it('should refuse Replication Time Control without metrics', async () => {
      const { status } = await callRoute(routes, '/buckets/b/replication-rules', 'POST', {
        rule: { ...REPLICATION_RULE, replicationTimeControl: true },
        role: { mode: 'existing', roleArn: ROLE_ARN },
      });

      expect(status).toBe(400);
    });
  });

  it('should send an inventory configuration to a bucket of the same account', async () => {
    const { status } = await callRoute(routes, '/buckets/b/inventory-configurations', 'PUT', {
      name: 'weekly',
      enabled: true,
      prefix: '',
      includesAllVersions: true,
      destinationBucket: 'reports',
      destinationPrefix: 'inventory',
      frequency: 'Weekly',
      format: 'Parquet',
      encryption: { type: 'SSE-S3' },
      optionalFields: ['Size'],
    });

    expect(status).toBe(204);
    const { input } = s3.commandCalls(PutBucketInventoryConfigurationCommand)[0]!.args[0];
    expect(input.InventoryConfiguration).toMatchObject({
      IncludedObjectVersions: 'All',
      OptionalFields: ['Size'],
      Destination: {
        S3BucketDestination: {
          AccountId: '000000000000',
          Bucket: 'arn:aws:s3:::reports',
          Encryption: { SSES3: {} },
        },
      },
    });
  });
});
