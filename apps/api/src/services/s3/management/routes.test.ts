import { CreateRoleCommand, DeleteRoleCommand, IAMClient } from '@aws-sdk/client-iam';
import {
  DeleteBucketLifecycleCommand,
  GetBucketInventoryConfigurationCommand,
  GetBucketLifecycleConfigurationCommand,
  GetBucketReplicationCommand,
  type InventoryConfiguration,
  type LifecycleRule,
  ListBucketInventoryConfigurationsCommand,
  PutBucketInventoryConfigurationCommand,
  PutBucketLifecycleConfigurationCommand,
  PutBucketReplicationCommand,
  type ReplicationRule,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { awsError, callRoute, createTestS3Context, withApiErrors } from '../s3-test-context.js';
import type { BucketManagement } from './management-service.js';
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

const STORED_REPLICATION_RULE: ReplicationRule = {
  ID: 'copy all',
  Status: 'Enabled',
  Priority: 1,
  Filter: { Prefix: '' },
  DeleteMarkerReplication: { Status: 'Enabled' },
  ExistingObjectReplication: { Status: 'Enabled' },
  SourceSelectionCriteria: { SseKmsEncryptedObjects: { Status: 'Enabled' } },
  Destination: {
    Bucket: 'arn:aws:s3:::replicas',
    Account: '111111111111',
    AccessControlTranslation: { Owner: 'Destination' },
    EncryptionConfiguration: { UseSourceMultiRegionKey: { Status: 'Enabled' } },
  },
};
const INVENTORY = {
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
};
const STORED_INVENTORY: InventoryConfiguration = {
  Id: 'weekly',
  IsEnabled: true,
  IncludedObjectVersions: 'All',
  Schedule: { Frequency: 'Weekly' },
  OptionalFields: ['Size'],
  Destination: {
    S3BucketDestination: {
      AccountId: '111111111111',
      Bucket: 'arn:aws:s3:::reports',
      Prefix: 'inventory',
      Format: 'Parquet',
      Encryption: { SSES3: {} },
    },
  },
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
    s3.on(GetBucketInventoryConfigurationCommand).rejects(awsError('NoSuchConfiguration', 404));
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

    it('should refuse an edit of a rule that changed since the page was opened', async () => {
      const path = '/buckets/b/lifecycle-rules/logs';
      const opened = { ...LIFECYCLE_RULE, usesDates: false };
      s3.on(GetBucketLifecycleConfigurationCommand).resolves({
        Rules: [{ ID: 'logs', Status: 'Disabled', Filter: { Prefix: 'logs/' } }],
      });

      const { status, body } = await callRoute(routes, path, 'PUT', {
        ...LIFECYCLE_RULE,
        expirationDays: 400,
        loaded: opened,
      });

      expect(status).toBe(409);
      expect(body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      expect(s3.commandCalls(PutBucketLifecycleConfigurationCommand)).toHaveLength(0);
    });

    it('should save an edit of a rule that is still as it was opened', async () => {
      const path = '/buckets/b/lifecycle-rules/logs';
      await callRoute(routes, '/buckets/b/lifecycle-rules', 'POST', LIFECYCLE_RULE);
      const stored = s3.commandCalls(PutBucketLifecycleConfigurationCommand)[0]!.args[0].input;
      s3.on(GetBucketLifecycleConfigurationCommand).resolves({
        Rules: stored.LifecycleConfiguration?.Rules,
      });

      const { status } = await callRoute(routes, path, 'PUT', {
        ...LIFECYCLE_RULE,
        expirationDays: 400,
        loaded: { ...LIFECYCLE_RULE, usesDates: false },
      });

      expect(status).toBe(204);
      const { input } = s3.commandCalls(PutBucketLifecycleConfigurationCommand)[1]!.args[0];
      expect(input.LifecycleConfiguration?.Rules).toMatchObject([{ Expiration: { Days: 400 } }]);
    });

    it('should store a rule again that the page knows is deleted', async () => {
      const path = '/buckets/b/lifecycle-rules/logs';
      const opened = { ...LIFECYCLE_RULE, usesDates: false };

      const first = await callRoute(routes, path, 'PUT', { ...LIFECYCLE_RULE, loaded: opened });
      const second = await callRoute(routes, path, 'PUT', { ...LIFECYCLE_RULE, loaded: null });

      expect([first.status, second.status]).toEqual([409, 204]);
      expect(s3.commandCalls(PutBucketLifecycleConfigurationCommand)).toHaveLength(1);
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

    it('should keep what the form does not know of the edited rule', async () => {
      s3.on(GetBucketReplicationCommand).resolves({
        ReplicationConfiguration: { Role: ROLE_ARN, Rules: [STORED_REPLICATION_RULE] },
      });

      const { status } = await callRoute(routes, '/buckets/b/replication-rules/copy all', 'PUT', {
        rule: { ...REPLICATION_RULE, enabled: false },
        role: { mode: 'existing', roleArn: ROLE_ARN },
        loaded: { roleArn: ROLE_ARN, rule: REPLICATION_RULE },
      });

      expect(status).toBe(204);
      const { input } = s3.commandCalls(PutBucketReplicationCommand)[0]!.args[0];
      expect(input.ReplicationConfiguration?.Rules?.[0]).toMatchObject({
        ...STORED_REPLICATION_RULE,
        Status: 'Disabled',
      });
    });

    describe('when S3 stores a part of the rule in another way than the form writes it', () => {
      const METRICS_WITHOUT_THRESHOLD: ReplicationRule = {
        ...STORED_REPLICATION_RULE,
        SourceSelectionCriteria: { ReplicaModifications: { Status: 'Disabled' } },
        Destination: { Bucket: 'arn:aws:s3:::replicas', Metrics: { Status: 'Enabled' } },
      };
      const OLD_VERSION: ReplicationRule = {
        ID: 'copy all',
        Status: 'Enabled',
        Prefix: 'logs/',
        Destination: { Bucket: 'arn:aws:s3:::replicas' },
      };

      async function editRule(
        stored: ReplicationRule,
        change: Partial<typeof REPLICATION_RULE>,
      ): Promise<ReplicationRule | undefined> {
        s3.on(GetBucketReplicationCommand).resolves({
          ReplicationConfiguration: { Role: ROLE_ARN, Rules: [stored] },
        });
        const { body } = await callRoute(routes, '/buckets/b/management');
        const { replication } = body as unknown as BucketManagement;
        const loadedRule = replication.status === 'ok' ? replication.value.rules[0] : undefined;
        const { status } = await callRoute(routes, '/buckets/b/replication-rules/copy all', 'PUT', {
          rule: { ...loadedRule, ...change },
          role: { mode: 'existing', roleArn: ROLE_ARN },
          loaded: { roleArn: ROLE_ARN, rule: loadedRule },
        });
        expect(status).toBe(204);
        const { input } = s3.commandCalls(PutBucketReplicationCommand)[0]!.args[0];
        return input.ReplicationConfiguration?.Rules?.[0];
      }

      it('should add nothing to the metrics and the source criteria of an edited rule', async () => {
        const saved = await editRule(METRICS_WITHOUT_THRESHOLD, {
          filter: { prefix: 'new/', tags: {} },
        });

        expect(saved).toEqual({ ...METRICS_WITHOUT_THRESHOLD, Filter: { Prefix: 'new/' } });
      });

      it('should add the threshold that Replication Time Control needs', async () => {
        const saved = await editRule(METRICS_WITHOUT_THRESHOLD, { replicationTimeControl: true });

        expect(saved?.Destination).toMatchObject({
          ReplicationTime: { Status: 'Enabled', Time: { Minutes: 15 } },
          Metrics: { Status: 'Enabled', EventThreshold: { Minutes: 15 } },
        });
      });

      it('should leave a rule of the old API version in that version', async () => {
        const saved = await editRule(OLD_VERSION, { enabled: false });

        expect(saved).toEqual({ ...OLD_VERSION, Status: 'Disabled' });
      });

      it('should go on with the delete markers that a rule of the old version replicates', async () => {
        const saved = await editRule(OLD_VERSION, { priority: 2 });

        expect(saved).toEqual({
          ID: 'copy all',
          Status: 'Enabled',
          Priority: 2,
          Filter: { Prefix: 'logs/' },
          DeleteMarkerReplication: { Status: 'Enabled' },
          Destination: { Bucket: 'arn:aws:s3:::replicas' },
        });
      });
    });

    it('should drop the account of the old bucket with a new destination', async () => {
      s3.on(GetBucketReplicationCommand).resolves({
        ReplicationConfiguration: { Role: ROLE_ARN, Rules: [STORED_REPLICATION_RULE] },
      });

      await callRoute(routes, '/buckets/b/replication-rules/copy all', 'PUT', {
        rule: { ...REPLICATION_RULE, destinationBucket: 'others' },
        role: { mode: 'existing', roleArn: ROLE_ARN },
      });

      const { input } = s3.commandCalls(PutBucketReplicationCommand)[0]!.args[0];
      const destination = input.ReplicationConfiguration?.Rules?.[0]?.Destination;
      expect(destination).toMatchObject({ Bucket: 'arn:aws:s3:::others' });
      expect(destination?.Account).toBeUndefined();
      expect(destination?.AccessControlTranslation).toBeUndefined();
    });

    it('should refuse an edit of a rule that changed since the page was opened', async () => {
      s3.on(GetBucketReplicationCommand).resolves({
        ReplicationConfiguration: {
          Role: ROLE_ARN,
          Rules: [{ ...STORED_REPLICATION_RULE, Status: 'Disabled' }],
        },
      });

      const { status, body } = await callRoute(
        routes,
        '/buckets/b/replication-rules/copy all',
        'PUT',
        {
          rule: { ...REPLICATION_RULE, priority: 5 },
          role: { mode: 'existing', roleArn: ROLE_ARN },
          loaded: { roleArn: ROLE_ARN, rule: REPLICATION_RULE },
        },
      );

      expect(status).toBe(409);
      expect(body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      expect(s3.commandCalls(PutBucketReplicationCommand)).toHaveLength(0);
    });

    it('should keep a role that was changed elsewhere, or refuse to replace it', async () => {
      const newerRole = 'arn:aws:iam::000000000000:role/newer';
      s3.on(GetBucketReplicationCommand).resolves({
        ReplicationConfiguration: { Role: newerRole, Rules: [STORED_REPLICATION_RULE] },
      });
      const rule = { ...REPLICATION_RULE, name: 'second', priority: 2 };
      const loaded = { roleArn: ROLE_ARN };

      const untouched = await callRoute(routes, '/buckets/b/replication-rules', 'POST', {
        rule,
        role: { mode: 'existing', roleArn: ROLE_ARN },
        loaded,
      });
      const edited = await callRoute(routes, '/buckets/b/replication-rules', 'POST', {
        rule,
        role: { mode: 'existing', roleArn: 'arn:aws:iam::000000000000:role/mine' },
        loaded,
      });

      expect([untouched.status, edited.status]).toEqual([201, 409]);
      const calls = s3.commandCalls(PutBucketReplicationCommand);
      expect(calls).toHaveLength(1);
      expect(calls[0]!.args[0].input.ReplicationConfiguration?.Role).toBe(newerRole);
    });

    it('should refuse Replication Time Control without metrics', async () => {
      const { status } = await callRoute(routes, '/buckets/b/replication-rules', 'POST', {
        rule: { ...REPLICATION_RULE, replicationTimeControl: true },
        role: { mode: 'existing', roleArn: ROLE_ARN },
      });

      expect(status).toBe(400);
    });
  });

  describe('inventory configurations', () => {
    const path = '/buckets/b/inventory-configurations';

    it('should send the reports to a bucket of the same account', async () => {
      const { status } = await callRoute(routes, path, 'PUT', INVENTORY);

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

    it('should keep the account of the bucket and the fields the form does not know', async () => {
      const optionalFields = ['Size', 'LifecycleExpirationDate'];
      s3.on(GetBucketInventoryConfigurationCommand).resolves({
        InventoryConfiguration: {
          ...STORED_INVENTORY,
          OptionalFields: ['Size', 'LifecycleExpirationDate'],
        },
      });

      const { status } = await callRoute(routes, path, 'PUT', {
        ...INVENTORY,
        optionalFields,
        enabled: false,
        loaded: { ...INVENTORY, optionalFields },
      });

      expect(status).toBe(204);
      const { input } = s3.commandCalls(PutBucketInventoryConfigurationCommand)[0]!.args[0];
      expect(input.InventoryConfiguration).toMatchObject({
        ...STORED_INVENTORY,
        IsEnabled: false,
        OptionalFields: optionalFields,
      });
    });

    it('should not replace a configuration that the page did not know', async () => {
      s3.on(GetBucketInventoryConfigurationCommand).resolves({
        InventoryConfiguration: STORED_INVENTORY,
      });

      const created = await callRoute(routes, path, 'PUT', { ...INVENTORY, loaded: null });
      const edited = await callRoute(routes, path, 'PUT', {
        ...INVENTORY,
        loaded: { ...INVENTORY, frequency: 'Daily' },
      });

      expect([created.status, edited.status]).toEqual([409, 409]);
      expect(created.body).toMatchObject({ error: { code: 'ConfigurationAlreadyExists' } });
      expect(edited.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      expect(s3.commandCalls(PutBucketInventoryConfigurationCommand)).toHaveLength(0);
    });
  });
});
