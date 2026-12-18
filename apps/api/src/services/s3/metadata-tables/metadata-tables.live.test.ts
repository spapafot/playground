import {
  DeleteNamespaceCommand,
  DeleteTableCommand,
  ListTablesCommand,
  S3TablesClient,
} from '@aws-sdk/client-s3tables';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import type { Section } from '../s3-common.js';
import { removeBuckets, sendS3 } from '../s3-live-test.js';
import type { MetadataConfiguration } from './metadata-tables-service.js';

const TABLES_TIMEOUT_MS = 30_000;

describeLive('S3 metadata tables on the emulator', () => {
  const bucket = uniqueName('lc-s3b-meta');
  const path = `/buckets/${bucket}/metadata-configuration`;
  let created: MetadataConfiguration | null = null;

  async function getConfiguration(): Promise<MetadataConfiguration | null> {
    const { body } = await sendS3<{
      metadataConfiguration: Section<MetadataConfiguration | null>;
    }>(path);
    const section = body.metadataConfiguration;
    if (section.status !== 'ok') throw new Error(`The section is ${section.status}.`);
    return section.value;
  }

  /** Deleting a metadata configuration leaves its tables behind, on AWS too. */
  async function deleteTables({ tableBucketArn, namespace }: MetadataConfiguration): Promise<void> {
    const config = loadConfig();
    const clients = new ClientFactory(config, new EmulatorConnection(config));
    const s3Tables = clients.provider('s3-tables-cleanup', (base) => new S3TablesClient(base))();
    const input = { tableBucketARN: tableBucketArn, namespace };
    const { tables } = await s3Tables.send(new ListTablesCommand(input));
    for (const table of tables ?? []) {
      await s3Tables.send(new DeleteTableCommand({ ...input, name: table.name }));
    }
    await s3Tables.send(new DeleteNamespaceCommand(input));
  }

  beforeAll(async () => {
    await sendS3('/buckets', 'POST', { name: bucket });
  });

  afterAll(async () => {
    if (created) await deleteTables(created);
    await removeBuckets([bucket]);
  });

  it(
    'should create, change and delete the metadata tables',
    async () => {
      expect(await getConfiguration()).toBeNull();

      const response = await sendS3(path, 'POST', {
        journalTable: { recordExpirationDays: 30 },
        inventoryTable: { enabled: false },
      });
      expect(response.status).toBe(201);
      created = await getConfiguration();
      expect(created).toMatchObject({
        journalTable: { recordExpirationDays: 30 },
        inventoryTable: null,
      });

      await expect
        .poll(async () => (await getConfiguration())?.journalTable.status, {
          timeout: TABLES_TIMEOUT_MS,
        })
        .toBe('ACTIVE');

      await sendS3(`${path}/journal-table`, 'PUT', { recordExpirationDays: null });
      await sendS3(`${path}/inventory-table`, 'PUT', { enabled: true });
      expect(await getConfiguration()).toMatchObject({
        journalTable: { recordExpirationDays: null },
        inventoryTable: { name: 'inventory' },
      });

      expect((await sendS3(path, 'DELETE')).status).toBe(204);
      expect(await getConfiguration()).toBeNull();
    },
    TABLES_TIMEOUT_MS * 2,
  );
});
