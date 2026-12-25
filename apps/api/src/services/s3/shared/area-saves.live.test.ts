import {
  CreateSecurityGroupCommand,
  DeleteSecurityGroupCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import {
  GetBucketEncryptionCommand,
  GetBucketLifecycleConfigurationCommand,
  PutBucketEncryptionCommand,
  PutBucketLifecycleConfigurationCommand,
} from '@aws-sdk/client-s3';
import {
  GetStorageLensConfigurationCommand,
  PutStorageLensConfigurationCommand,
  S3ControlClient,
  type StorageLensConfiguration,
} from '@aws-sdk/client-s3-control';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { s3ControlEndpointProvider } from '../../../emulator/s3-endpoints.js';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import type { AccessPointDetail } from '../access-points/access-points-service.js';
import type { DirectoryBucketDetail } from '../directory-buckets/directory-buckets-service.js';
import type { DirectoryLifecycleRule } from '../directory-buckets/lifecycle-rules.js';
import type { CreatedFileSystem, FileSystemDetail } from '../file-systems/file-systems-service.js';
import type { MountTarget } from '../file-systems/mount-targets.js';
import type { Dashboard } from '../storage-lens/storage-lens-service.js';
import type { TableBucketDetail } from '../table-buckets/table-buckets-service.js';
import type { TableReplication } from '../table-buckets/table-replication.js';
import type { TableDetail } from '../table-buckets/tables-service.js';
import type { VectorBucketDetail } from '../vector-buckets/vector-buckets-service.js';
import { callRoute } from './area-test-context.js';
import {
  createLiveBucket,
  expectLive,
  liveS3App,
  removeLiveBucket,
  waitFor,
} from './live-test-helpers.js';

const config = loadConfig();
const factory = new ClientFactory(config, new EmulatorConnection(config));
const ec2 = factory.provider('area-saves-ec2', (base) => new EC2Client(base));
const s3Control = factory.provider(
  'area-saves-s3-control',
  (base) => new S3ControlClient({ ...base, endpointProvider: s3ControlEndpointProvider(base) }),
);
const ZONE_ID = 'use1-az4';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-sto-area';
const ACCOUNT_ARN = 'arn:aws:iam::000000000000:root';

interface OutdatedSave<State> {
  path: string;
  /** The setting as its GET route answers it. */
  read: () => Promise<State>;
  /** The body of the change that is made elsewhere while a page is open. */
  elsewhere: object;
  /** The body of the page's own save. */
  edited: object;
}

/** Saves from a page that was opened before another change, and then from the current state. */
async function expectSafeSave<State>({
  path,
  read,
  elsewhere,
  edited,
}: OutdatedSave<State>): Promise<State> {
  const opened = await read();
  await expectLive(204, path, 'PUT', elsewhere);
  const changed = await read();
  expect(changed).not.toEqual(opened);

  const refused = await expectLive(409, path, 'PUT', { ...edited, loaded: opened });

  expect(refused).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
  expect(await read()).toEqual(changed);
  await expectLive(204, path, 'PUT', { ...edited, loaded: changed });
  return read();
}

function policyOf(action: string, resource: string): string {
  return JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      { Effect: 'Allow', Principal: { AWS: ACCOUNT_ARN }, Action: action, Resource: resource },
    ],
  });
}

/** The save of a policy, of which only the action changes. */
function policySave(
  path: string,
  resource: string,
  actions: [string, string],
  read: () => Promise<{ policy: string | null }>,
): OutdatedSave<string | null> {
  return {
    path: `${path}/policy`,
    read: async () => (await read()).policy,
    elsewhere: { policy: policyOf(actions[0], resource) },
    edited: { policy: policyOf(actions[1], resource) },
  };
}

describeLive('S3 saves from an outdated page against the emulator', () => {
  describe('a directory bucket', () => {
    let bucket: DirectoryBucketDetail;
    let path = '';

    async function readBucket(): Promise<DirectoryBucketDetail> {
      return (await expectLive<{ bucket: DirectoryBucketDetail }>(200, path)).bucket;
    }

    beforeAll(async () => {
      const body = { baseName: uniqueName('lc-sto-dir'), availabilityZoneId: ZONE_ID };
      const created = await expectLive<{ bucket: DirectoryBucketDetail }>(
        201,
        '/directory-buckets',
        'POST',
        body,
      );
      bucket = created.bucket;
      path = `/directory-buckets/${bucket.name}`;
    });

    afterAll(async () => {
      await callRoute(liveS3App, `/api/s3${path}`, 'DELETE');
    });

    it('should refuse an outdated policy', async () => {
      const save = policySave(
        path,
        // The emulator refuses the ARN of a directory bucket in its policy
        '*',
        ['s3express:CreateSession', 's3express:GetBucketPolicy'],
        readBucket,
      );

      const saved = await expectSafeSave(save);

      expect(saved).toContain('GetBucketPolicy');
    });

    it('should keep the blocked encryption types when the key type changes', async () => {
      await factory.s3().send(
        new PutBucketEncryptionCommand({
          Bucket: bucket.name,
          ServerSideEncryptionConfiguration: {
            Rules: [
              {
                ApplyServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' },
                BucketKeyEnabled: true,
                BlockedEncryptionTypes: { EncryptionType: ['SSE-C'] },
              },
            ],
          },
        }),
      );
      const { encryption } = await readBucket();

      await expectLive(204, `${path}/encryption`, 'PUT', { type: 'aws:kms', loaded: encryption });
      await expectLive(409, `${path}/encryption`, 'PUT', { type: 'AES256', loaded: encryption });

      const stored = await factory
        .s3()
        .send(new GetBucketEncryptionCommand({ Bucket: bucket.name }));
      expect(stored.ServerSideEncryptionConfiguration?.Rules).toMatchObject([
        {
          ApplyServerSideEncryptionByDefault: { SSEAlgorithm: 'aws:kms' },
          BucketKeyEnabled: true,
          BlockedEncryptionTypes: { EncryptionType: ['SSE-C'] },
        },
      ]);
    });

    it('should change one lifecycle rule and keep the ones that were added since', async () => {
      const own: DirectoryLifecycleRule = {
        id: 'own',
        isEnabled: true,
        prefix: 'logs/',
        objectSizeGreaterThan: null,
        objectSizeLessThan: null,
        expirationDays: 7,
        abortIncompleteUploadDays: null,
      };
      await expectLive(204, `${path}/lifecycle`, 'PUT', { rules: [own] });
      const readRules = async () =>
        (
          await factory
            .s3()
            .send(new GetBucketLifecycleConfigurationCommand({ Bucket: bucket.name }))
        ).Rules ?? [];
      const elsewhere = {
        ID: 'elsewhere',
        Status: 'Enabled',
        Filter: { Prefix: 'tmp/' },
        Expiration: { Days: 1 },
      } as const;
      await factory.s3().send(
        new PutBucketLifecycleConfigurationCommand({
          Bucket: bucket.name,
          LifecycleConfiguration: { Rules: [...(await readRules()), elsewhere] },
        }),
      );

      await expectLive(204, `${path}/lifecycle`, 'PUT', {
        rules: [{ ...own, expirationDays: 30 }],
        loaded: [own],
      });
      await expectLive(409, `${path}/lifecycle`, 'PUT', {
        rules: [{ ...own, isEnabled: false }],
        loaded: [own],
      });

      expect(await readRules()).toMatchObject([
        { ID: 'own', Status: 'Enabled', Expiration: { Days: 30 } },
        elsewhere,
      ]);
    });

    it('should refuse an outdated scope and policy of its access point', async () => {
      const name = `${uniqueName('lc-sto-dap')}--${ZONE_ID}--xa-s3`;
      const accessPointPath = `/access-points/${name}`;
      const { accessPoint } = await expectLive<{ accessPoint: AccessPointDetail }>(
        201,
        '/access-points',
        'POST',
        {
          name,
          bucket: bucket.name,
          publicAccessBlock: {
            blockPublicAcls: true,
            ignorePublicAcls: true,
            blockPublicPolicy: true,
            restrictPublicBuckets: true,
          },
        },
      );
      const read = async () =>
        (await expectLive<{ accessPoint: AccessPointDetail }>(200, accessPointPath)).accessPoint;

      try {
        const scope = await expectSafeSave({
          path: `${accessPointPath}/scope`,
          read: async () => (await read()).scope,
          elsewhere: { prefixes: ['a/*'], permissions: ['GetObject'] },
          edited: { prefixes: ['b/*'], permissions: [] },
        });
        const policy = await expectSafeSave(
          policySave(
            accessPointPath,
            accessPoint.arn,
            ['s3express:CreateSession', 's3express:GetAccessPoint'],
            read,
          ),
        );

        expect(scope).toEqual({ prefixes: ['b/*'], permissions: [] });
        expect(policy).toContain('GetAccessPoint');
      } finally {
        await callRoute(liveS3App, `/api/s3${accessPointPath}`, 'DELETE');
      }
    });
  });

  describe('a table bucket', () => {
    const tablePart = '/tables/sales/orders';
    let bucket: TableBucketDetail;
    let destination: TableBucketDetail;
    let path = '';

    async function createTableBucket(): Promise<TableBucketDetail> {
      const body = { name: uniqueName('lc-sto-tables') };
      return (await expectLive<{ bucket: TableBucketDetail }>(201, '/table-buckets', 'POST', body))
        .bucket;
    }

    async function readBucket(): Promise<TableBucketDetail> {
      return (await expectLive<{ bucket: TableBucketDetail }>(200, path)).bucket;
    }

    async function readTable(): Promise<TableDetail> {
      return (await expectLive<{ table: TableDetail }>(200, `${path}${tablePart}`)).table;
    }

    beforeAll(async () => {
      bucket = await createTableBucket();
      destination = await createTableBucket();
      path = `/table-buckets/${bucket.name}`;
      await expectLive(201, `${path}/namespaces`, 'POST', { name: 'sales' });
      await expectLive(201, `${path}/tables`, 'POST', { name: 'orders', namespace: 'sales' });
    });

    afterAll(async () => {
      const apiPath = `/api/s3${path}`;
      await callRoute(liveS3App, `${apiPath}${tablePart}/replication`, 'DELETE');
      await callRoute(liveS3App, `${apiPath}${tablePart}`, 'DELETE');
      await callRoute(liveS3App, `${apiPath}/namespaces/sales`, 'DELETE');
      await callRoute(liveS3App, `${apiPath}/replication`, 'DELETE');
      await callRoute(liveS3App, apiPath, 'DELETE');
      await callRoute(liveS3App, `/api/s3/table-buckets/${destination.name}`, 'DELETE');
    });

    it('should refuse outdated policies of the bucket and of a table', async () => {
      const forBucket = await expectSafeSave(
        policySave(
          path,
          bucket.arn,
          ['s3tables:GetTableBucket', 's3tables:ListNamespaces'],
          readBucket,
        ),
      );
      const table = await readTable();
      const forTable = await expectSafeSave(
        policySave(
          `${path}${tablePart}`,
          table.arn,
          ['s3tables:GetTable', 's3tables:GetTableData'],
          readTable,
        ),
      );

      expect(forBucket).toContain('ListNamespaces');
      expect(forTable).toContain('GetTableData');
    });

    it('should refuse outdated maintenance settings', async () => {
      const fileRemoval = await expectSafeSave({
        path: `${path}/file-removal`,
        read: async () => (await readBucket()).fileRemoval,
        elsewhere: { isEnabled: true, unreferencedDays: 5, nonCurrentDays: 20 },
        edited: { isEnabled: true, unreferencedDays: 4, nonCurrentDays: 10 },
      });
      const compaction = await expectSafeSave({
        path: `${path}${tablePart}/compaction`,
        read: async () => (await readTable()).compaction,
        elsewhere: { isEnabled: true, targetFileSizeMB: 128, strategy: 'binpack' },
        edited: { isEnabled: false, targetFileSizeMB: 512, strategy: 'auto' },
      });
      const snapshots = await expectSafeSave({
        path: `${path}${tablePart}/snapshots`,
        read: async () => (await readTable()).snapshots,
        elsewhere: { isEnabled: true, minSnapshotsToKeep: 9, maxSnapshotAgeHours: 48 },
        edited: { isEnabled: true, minSnapshotsToKeep: 2, maxSnapshotAgeHours: 120 },
      });

      expect(fileRemoval).toEqual({ isEnabled: true, unreferencedDays: 4, nonCurrentDays: 10 });
      expect(compaction).toMatchObject({ isEnabled: false });
      expect(snapshots).toEqual({
        isEnabled: true,
        minSnapshotsToKeep: 2,
        maxSnapshotAgeHours: 120,
      });
    });

    it('should refuse outdated replication configurations', async () => {
      const input = (publishMetrics: boolean) => ({
        roleArn: ROLE_ARN,
        destinations: [{ bucketArn: destination.arn, publishMetrics }],
      });
      const readOfBucket = async () =>
        (
          await expectLive<{ replication: TableReplication['configuration'] }>(
            200,
            `${path}/replication`,
          )
        ).replication;
      const readOfTable = async () =>
        (
          await expectLive<{ replication: TableReplication }>(
            200,
            `${path}${tablePart}/replication`,
          )
        ).replication.configuration;

      // Opened without a configuration, and then with one
      for (const [replicationPath, read] of [
        [`${path}/replication`, readOfBucket],
        [`${path}${tablePart}/replication`, readOfTable],
      ] as const) {
        const save = { path: replicationPath, read };
        await expectSafeSave({ ...save, elsewhere: input(true), edited: input(false) });
        const saved = await expectSafeSave({
          ...save,
          elsewhere: input(true),
          edited: input(false),
        });
        expect(saved).toMatchObject(input(false));

        await expectLive(204, replicationPath, 'DELETE');
        await expectLive(409, replicationPath, 'PUT', { ...input(true), loaded: saved });
        expect(await read()).toBeNull();
      }
    });
  });

  it('should refuse outdated logging and an outdated policy of a vector bucket', async () => {
    const name = uniqueName('lc-sto-vectors');
    const target = await createLiveBucket('vector-logs');
    const path = `/vector-buckets/${name}`;
    const { bucket } = await expectLive<{ bucket: VectorBucketDetail }>(
      201,
      '/vector-buckets',
      'POST',
      { name },
    );
    const read = async () => (await expectLive<{ bucket: VectorBucketDetail }>(200, path)).bucket;
    const logging = { targetBucket: target, targetPrefix: 'a/', partitionDateSource: 'EventTime' };

    try {
      const savedLogging = await expectSafeSave({
        path: `${path}/logging`,
        read: async () => (await read()).logging,
        elsewhere: { logging },
        edited: { logging: { ...logging, targetPrefix: 'b/' } },
      });
      const policy = await expectSafeSave(
        policySave(path, bucket.arn, ['s3vectors:GetVectorBucket', 's3vectors:ListIndexes'], read),
      );

      expect(savedLogging).toEqual({ ...logging, targetPrefix: 'b/' });
      expect(policy).toContain('ListIndexes');
    } finally {
      await callRoute(liveS3App, `/api/s3${path}`, 'DELETE');
      await removeLiveBucket(target);
    }
  });

  it('should keep what a Storage Lens dashboard has beside the form', async () => {
    const name = uniqueName('lc-sto-lens');
    const AccountId = '000000000000';
    const configuration = {
      Id: name,
      IsEnabled: true,
      AccountLevel: {
        StorageLensGroupLevel: {
          SelectionCriteria: {
            Include: ['arn:aws:s3:eu-west-1:111122223333:storage-lens-group/finance'],
          },
        },
        BucketLevel: {},
      },
      DataExport: {
        CloudWatchMetrics: { IsEnabled: false },
        S3BucketDestination: {
          Format: 'CSV',
          OutputSchemaVersion: 'V_1',
          AccountId: '111122223333',
          Arn: 'arn:aws:s3:::lc-sto-report',
        },
        StorageLensTableDestination: { IsEnabled: true, Encryption: { SSES3: {} } },
      },
    } satisfies StorageLensConfiguration;
    const path = `/storage-lens/${name}`;
    const read = async () =>
      (await expectLive<{ dashboard: Dashboard }>(200, path)).dashboard.settings;
    await s3Control().send(
      new PutStorageLensConfigurationCommand({
        AccountId,
        ConfigId: name,
        StorageLensConfiguration: configuration,
      }),
    );

    try {
      const opened = await read();
      await expectLive(204, path, 'PUT', {
        settings: { ...opened, isEnabled: false },
        loaded: opened,
      });
      await expectLive(409, path, 'PUT', { settings: opened, loaded: opened });

      const stored = await s3Control().send(
        new GetStorageLensConfigurationCommand({ AccountId, ConfigId: name }),
      );
      expect(stored.StorageLensConfiguration).toMatchObject({ ...configuration, IsEnabled: false });
    } finally {
      await callRoute(liveS3App, `/api/s3${path}`, 'DELETE');
    }
  });

  it('should refuse outdated settings of a table dashboard and of a Storage Lens group', async () => {
    const name = uniqueName('lc-sto-lens');
    const settings = {
      isEnabled: true,
      scope: { mode: 'all', tableBuckets: [] },
      metricCategories: [],
      isCloudWatchPublished: false,
      metricsExport: null,
      tableExport: { encryption: 'SSE-S3' },
    };
    const filter = {
      operator: 'and',
      prefixes: ['logs/'],
      suffixes: [],
      tags: [],
      objectAge: null,
      objectSize: null,
    };
    const dashboardPath = `/storage-lens-tables/${name}`;
    const groupPath = `/storage-lens-groups/${name}`;
    await expectLive(201, '/storage-lens-tables', 'POST', { name, settings });
    await expectLive(201, '/storage-lens-groups', 'POST', { name, filter });

    try {
      for (const [path, read, change] of [
        [
          dashboardPath,
          async () =>
            (await expectLive<{ dashboard: { settings: object } }>(200, dashboardPath)).dashboard
              .settings,
          (value: boolean) => ({ settings: { ...settings, isCloudWatchPublished: value } }),
        ],
        [
          groupPath,
          async () =>
            (await expectLive<{ group: { filter: object } }>(200, groupPath)).group.filter,
          (value: boolean) => ({ filter: { ...filter, suffixes: value ? ['.txt'] : ['.png'] } }),
        ],
      ] as const) {
        const saved = await expectSafeSave({
          path,
          read,
          elsewhere: change(true),
          edited: change(false),
        });
        expect(Object.values(change(false))).toEqual([saved]);
      }
    } finally {
      await callRoute(liveS3App, `/api/s3${dashboardPath}`, 'DELETE');
      await callRoute(liveS3App, `/api/s3${groupPath}`, 'DELETE');
    }
  });

  it('should refuse outdated synchronization rules and keep security groups that were added', async () => {
    const bucketName = await createLiveBucket('sync', { versioning: true });
    const vpcs = await callRoute(liveS3App, '/api/ec2/network/vpcs');
    const vpcId = (vpcs.body as { vpcs: { vpcId: string; isDefault: boolean }[] }).vpcs.find(
      ({ isDefault }) => isDefault,
    )?.vpcId;
    const subnets = await callRoute(liveS3App, `/api/ec2/network/subnets?vpcId=${vpcId}`);
    const subnetId = (subnets.body as { subnets: { subnetId: string }[] }).subnets[0]?.subnetId;
    const groupIds: string[] = [];
    for (const suffix of ['kept', 'elsewhere', 'chosen']) {
      const { GroupId } = await ec2().send(
        new CreateSecurityGroupCommand({
          GroupName: uniqueName(`lc-sto-${suffix}`),
          Description: 'Playground live test',
          VpcId: vpcId,
        }),
      );
      groupIds.push(GroupId ?? '');
    }
    const [kept = '', elsewhere = '', chosen = ''] = groupIds;
    const { fileSystem } = await expectLive<CreatedFileSystem>(201, '/file-systems', 'POST', {
      bucketName,
      roleArn: ROLE_ARN,
      subnetIds: [subnetId],
    });
    const path = `/file-systems/${fileSystem.id}`;
    const read = async () =>
      (await expectLive<{ fileSystem: FileSystemDetail }>(200, path)).fileSystem;
    const rulesOf = (expirationDays: number) => ({
      importRules: [{ prefix: '', trigger: 'ON_FILE_ACCESS', sizeLessThan: 1024 }],
      expirationDays,
    });

    try {
      const save = {
        path: `${path}/synchronization`,
        read: async () => (await read()).synchronization,
      };
      // Opened with the default rules, and then with stored ones
      await expectSafeSave({ ...save, elsewhere: rulesOf(30), edited: rulesOf(7) });
      const saved = await expectSafeSave({ ...save, elsewhere: rulesOf(60), edited: rulesOf(8) });
      expect(saved).toMatchObject(rulesOf(8));

      const readMountTarget = async () =>
        (await expectLive<{ mountTargets: MountTarget[] }>(200, `${path}/mount-targets`))
          .mountTargets[0];
      const mountTarget = await waitFor(readMountTarget, (found) => found?.status === 'available');
      const groupsPath = `${path}/mount-targets/${mountTarget?.id}/security-groups`;
      await expectLive(204, groupsPath, 'PUT', { securityGroupIds: [kept, elsewhere] });
      await expectLive(204, groupsPath, 'PUT', {
        securityGroupIds: [kept, chosen],
        loaded: [kept],
      });
      expect((await readMountTarget())?.securityGroupIds.toSorted()).toEqual(groupIds.toSorted());
    } finally {
      await callRoute(liveS3App, `/api/s3${path}`, 'DELETE');
      await removeLiveBucket(bucketName);
      for (const GroupId of groupIds) {
        // The network interface of the mount target may still hold its groups for a moment
        await waitFor(
          () =>
            ec2()
              .send(new DeleteSecurityGroupCommand({ GroupId }))
              .then(() => true)
              .catch(() => false),
          Boolean,
        );
      }
    }
  });
});
