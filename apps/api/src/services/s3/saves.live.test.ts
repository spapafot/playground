import {
  GetBucketAnalyticsConfigurationCommand,
  GetBucketInventoryConfigurationCommand,
  GetBucketLoggingCommand,
  GetBucketMetricsConfigurationCommand,
  GetBucketReplicationCommand,
  PutBucketAnalyticsConfigurationCommand,
  PutBucketInventoryConfigurationCommand,
  PutBucketLoggingCommand,
  PutBucketMetricsConfigurationCommand,
  PutBucketReplicationCommand,
  type AnalyticsConfiguration,
  type InventoryConfiguration,
  type LoggingEnabled,
  type ReplicationConfiguration,
} from '@aws-sdk/client-s3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, uniqueName } from '../../test/live-emulator.js';
import type { BucketManagement } from './management/management-service.js';
import type { AnalyticsConfiguration as AnalyticsDto } from './metrics/storage-class-analysis.js';
import type { BucketProperties } from './properties/properties-service.js';
import type { Section } from './s3-common.js';
import { removeBuckets, sendS3 } from './s3-live-test.js';

const ACCOUNT_ID = '000000000000';
const OTHER_ACCOUNT_ID = '111122223333';
const ROLE_ARN = `arn:aws:iam::${ACCOUNT_ID}:role/lc-sto-replicate`;
const CHANGED = { status: 409, body: { error: { code: 'ChangedSinceOpened' } } };

function valueOf<Value>(section: Section<Value>): Value {
  if (section.status !== 'ok') throw new Error(`The section is ${section.status}`);
  return section.value;
}

function onlyItem<Item>(items: Item[]): Item {
  const [item] = items;
  if (!item || items.length > 1) throw new Error(`Expected one item, got ${items.length}`);
  return item;
}

/** The settings are made with the SDK, with parts that no form of the console knows. */
describeLive('Saves of S3 settings next to other clients', () => {
  const config = loadConfig();
  const s3 = new ClientFactory(config, new EmulatorConnection(config)).s3;
  const bucket = uniqueName('lc-sto-saves');
  const target = uniqueName('lc-sto-target');
  const targetArn = `arn:aws:s3:::${target}`;
  const path = `/buckets/${bucket}`;

  beforeAll(async () => {
    for (const name of [bucket, target]) {
      await sendS3('/buckets', 'POST', {
        name,
        versioning: true,
        ownership: 'BucketOwnerPreferred',
      });
    }
  });

  afterAll(async () => {
    await removeBuckets([bucket, target]);
  });

  describe('configurations with parts the forms do not know', () => {
    async function getManagement(): Promise<BucketManagement> {
      return (await sendS3<BucketManagement>(`${path}/management`)).body;
    }

    it('should keep the owner override of an edited replication rule', async () => {
      const configuration: ReplicationConfiguration = {
        Role: ROLE_ARN,
        Rules: [
          {
            ID: 'copy',
            Status: 'Enabled',
            Priority: 1,
            Filter: { Prefix: 'a/' },
            DeleteMarkerReplication: { Status: 'Disabled' },
            Destination: {
              Bucket: targetArn,
              Account: ACCOUNT_ID,
              AccessControlTranslation: { Owner: 'Destination' },
            },
          },
        ],
      };
      await s3().send(
        new PutBucketReplicationCommand({
          Bucket: bucket,
          ReplicationConfiguration: configuration,
        }),
      );
      const { roleArn, rules } = valueOf((await getManagement()).replication);
      const rule = onlyItem(rules);
      const body = {
        rule: { ...rule, enabled: false },
        role: { mode: 'existing', roleArn },
        loaded: { roleArn, rule },
      };

      const saved = await sendS3(`${path}/replication-rules/copy`, 'PUT', body);
      const outdated = await sendS3(`${path}/replication-rules/copy`, 'PUT', body);

      expect(saved.status).toBe(204);
      expect(outdated).toMatchObject(CHANGED);
      const stored = await s3().send(new GetBucketReplicationCommand({ Bucket: bucket }));
      expect(stored.ReplicationConfiguration).toEqual({
        ...configuration,
        Rules: [{ ...onlyItem(configuration.Rules ?? []), Status: 'Disabled' }],
      });
    });

    it('should keep the account of an inventory destination and all optional fields', async () => {
      const configuration: InventoryConfiguration = {
        Id: 'all',
        IsEnabled: true,
        IncludedObjectVersions: 'All',
        Schedule: { Frequency: 'Daily' },
        OptionalFields: ['Size', 'LifecycleExpirationDate'],
        Destination: {
          S3BucketDestination: { AccountId: OTHER_ACCOUNT_ID, Bucket: targetArn, Format: 'CSV' },
        },
      };
      await s3().send(
        new PutBucketInventoryConfigurationCommand({
          Bucket: bucket,
          Id: 'all',
          InventoryConfiguration: configuration,
        }),
      );
      const loaded = onlyItem(valueOf((await getManagement()).inventory));
      const body = { ...loaded, frequency: 'Weekly', loaded };

      const saved = await sendS3(`${path}/inventory-configurations`, 'PUT', body);
      const outdated = await sendS3(`${path}/inventory-configurations`, 'PUT', body);
      const created = await sendS3(`${path}/inventory-configurations`, 'PUT', {
        ...body,
        loaded: null,
      });

      expect(saved.status).toBe(204);
      expect(outdated).toMatchObject(CHANGED);
      expect(created).toMatchObject({
        status: 409,
        body: { error: { code: 'ConfigurationAlreadyExists' } },
      });
      const stored = await s3().send(
        new GetBucketInventoryConfigurationCommand({ Bucket: bucket, Id: 'all' }),
      );
      expect(stored.InventoryConfiguration).toEqual({
        ...configuration,
        Schedule: { Frequency: 'Weekly' },
      });
    });

    it('should keep the access point of a request metrics filter', async () => {
      const accessPointArn = `arn:aws:s3:us-east-1:${ACCOUNT_ID}:accesspoint/lc-sto-reports`;
      await s3().send(
        new PutBucketMetricsConfigurationCommand({
          Bucket: bucket,
          Id: 'reports',
          MetricsConfiguration: { Id: 'reports', Filter: { AccessPointArn: accessPointArn } },
        }),
      );
      const loaded = { name: 'reports', filter: { prefix: '', tags: {} } };

      const saved = await sendS3(`${path}/metrics-filters`, 'PUT', {
        name: 'reports',
        filter: { prefix: '2026/', tags: {} },
        loaded,
      });

      expect(saved.status).toBe(204);
      const stored = await s3().send(
        new GetBucketMetricsConfigurationCommand({ Bucket: bucket, Id: 'reports' }),
      );
      expect(stored.MetricsConfiguration).toEqual({
        Id: 'reports',
        Filter: { And: { Prefix: '2026/', AccessPointArn: accessPointArn } },
      });
    });

    it('should keep the account of the bucket an analysis is exported to', async () => {
      const configuration: AnalyticsConfiguration = {
        Id: 'usage',
        StorageClassAnalysis: {
          DataExport: {
            OutputSchemaVersion: 'V_1',
            Destination: {
              S3BucketDestination: {
                Format: 'CSV',
                Bucket: targetArn,
                BucketAccountId: OTHER_ACCOUNT_ID,
                Prefix: 'usage',
              },
            },
          },
        },
      };
      await s3().send(
        new PutBucketAnalyticsConfigurationCommand({
          Bucket: bucket,
          Id: 'usage',
          AnalyticsConfiguration: configuration,
        }),
      );
      const { body } = await sendS3<{ analyticsConfigurations: Section<AnalyticsDto[]> }>(
        `${path}/metrics`,
      );
      const loaded = onlyItem(valueOf(body.analyticsConfigurations));

      const saved = await sendS3(`${path}/analytics-configurations`, 'PUT', {
        ...loaded,
        filter: { prefix: 'logs/', tags: {} },
        loaded,
      });

      expect(saved.status).toBe(204);
      const stored = await s3().send(
        new GetBucketAnalyticsConfigurationCommand({ Bucket: bucket, Id: 'usage' }),
      );
      expect(stored.AnalyticsConfiguration).toEqual({
        ...configuration,
        Filter: { Prefix: 'logs/' },
      });
    });

    it('should keep the grants of server access logging', async () => {
      const logging: LoggingEnabled = {
        TargetBucket: target,
        TargetPrefix: 'access/',
        TargetGrants: [
          {
            Grantee: {
              Type: 'Group',
              URI: 'http://acs.amazonaws.com/groups/global/AuthenticatedUsers',
            },
            Permission: 'READ',
          },
        ],
      };
      await s3().send(
        new PutBucketLoggingCommand({
          Bucket: bucket,
          BucketLoggingStatus: { LoggingEnabled: logging },
        }),
      );
      const { body: properties } = await sendS3<BucketProperties>(`${path}/properties`);
      const loaded = valueOf(properties.accessLogging);
      const body = { logging: { ...loaded, targetPrefix: 'web/' }, loaded };

      const saved = await sendS3(`${path}/access-logging`, 'PUT', body);
      const outdated = await sendS3(`${path}/access-logging`, 'PUT', body);

      expect(saved.status).toBe(204);
      expect(outdated).toMatchObject(CHANGED);
      const stored = await s3().send(new GetBucketLoggingCommand({ Bucket: bucket }));
      expect(stored.LoggingEnabled).toMatchObject({ ...logging, TargetPrefix: 'web/' });
    });
  });
});
