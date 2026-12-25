import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import {
  createTable,
  dropTables,
  getTable,
  sendDynamodb,
  waitFor,
  waitForTableActive,
} from '../dynamodb-live-helpers.js';

const KEY_PENDING_WINDOW_DAYS = 7;

function readPolicy(accountId: string, tableArn: string, action: string): string {
  return JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { AWS: `arn:aws:iam::${accountId}:root` },
        Action: action,
        Resource: tableArn,
      },
    ],
  });
}

describeLive('DynamoDB table settings against the live emulator', () => {
  const prefix = uniqueName('lc-ddb-set');
  const plainTable = `${prefix}-plain`;
  const fullTable = `${prefix}-full`;
  const indexedTable = `${prefix}-gsi`;
  const createdTables = [plainTable, fullTable, indexedTable];
  let accountId = '';
  let keyArn = '';
  let keyId = '';

  beforeAll(async () => {
    const plain = await createTable({ name: plainTable, partitionKey: { name: 'pk', type: 'S' } });
    accountId = plain.arn.split(':')[4] ?? '';
    const response = await liveApp().request('/api/kms/keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        alias: prefix,
        policy: JSON.stringify({
          Version: '2012-10-17',
          Statement: [
            {
              Effect: 'Allow',
              Principal: { AWS: `arn:aws:iam::${accountId}:root` },
              Action: 'kms:*',
              Resource: '*',
            },
          ],
        }),
      }),
    });
    expect(response.status).toBe(201);
    const { key } = (await response.json()) as { key: { arn: string; keyId: string } };
    keyArn = key.arn;
    keyId = key.keyId;
  });

  afterAll(async () => {
    await dropTables(createdTables);
    if (keyId) {
      await liveApp().request(`/api/kms/keys/${keyId}/deletion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pendingWindowInDays: KEY_PENDING_WINDOW_DAYS }),
      });
    }
  });

  it('should create a table with indexes, a customer managed key, warm throughput and a policy', async () => {
    // Arrange
    const tableArn = `arn:aws:dynamodb:us-east-1:${accountId}:table/${fullTable}`;

    // Act
    const table = await createTable({
      name: fullTable,
      partitionKey: { name: 'pk', type: 'S' },
      sortKey: { name: 'sk', type: 'S' },
      globalIndexes: [
        {
          name: 'by-status',
          partitionKey: { name: 'status', type: 'S' },
          projectionType: 'INCLUDE',
          nonKeyAttributes: ['total'],
        },
      ],
      localIndexes: [{ name: 'by-date', sortKey: { name: 'date', type: 'N' } }],
      encryption: { type: 'CUSTOMER_MANAGED', kmsKeyId: keyArn },
      warmThroughput: { readUnitsPerSecond: 13000, writeUnitsPerSecond: 5000 },
      resourcePolicy: readPolicy(accountId, tableArn, 'dynamodb:GetItem'),
    });

    // Assert
    expect(table.indexes.map((index) => [index.name, index.kind])).toEqual([
      ['by-status', 'GSI'],
      ['by-date', 'LSI'],
    ]);
    expect(table.encryption).toEqual({ type: 'CUSTOMER_MANAGED', kmsKeyArn: keyArn });
    expect(table.warmThroughput).toMatchObject({
      readUnitsPerSecond: 13000,
      writeUnitsPerSecond: 5000,
    });
    expect(table.hasResourcePolicy).toBe(true);
  });

  it('should refuse a key that does not exist and leave no table behind', async () => {
    // Arrange
    const name = `${prefix}-badkey`;

    // Act
    const response = await sendDynamodb<{ error: { message: string } }>('/tables', 'POST', {
      name,
      partitionKey: { name: 'pk', type: 'S' },
      encryption: { type: 'CUSTOMER_MANAGED', kmsKeyId: 'alias/lc-ddb-missing-key' },
    });

    // Assert
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe(
      "The AWS KMS key alias/lc-ddb-missing-key doesn't exist.",
    );
    expect((await sendDynamodb(`/tables/${name}`)).status).toBe(404);
  });

  it('should move the table to an AWS managed key, another class, warm throughput and a stream', async () => {
    // Act
    const encryption = await sendDynamodb(`/tables/${plainTable}`, 'PATCH', {
      encryption: { type: 'AWS_MANAGED' },
    });
    await waitForTableActive(plainTable);
    const settings = await sendDynamodb(`/tables/${plainTable}`, 'PATCH', {
      tableClass: 'STANDARD_INFREQUENT_ACCESS',
      warmThroughput: { readUnitsPerSecond: 14000, writeUnitsPerSecond: 4500 },
      stream: { enabled: true, viewType: 'NEW_AND_OLD_IMAGES' },
    });
    const table = await waitFor(
      () => getTable(plainTable),
      (current) =>
        current.status === 'ACTIVE' &&
        current.tableClass === 'STANDARD_INFREQUENT_ACCESS' &&
        current.warmThroughput?.status !== 'UPDATING',
    );

    // Assert
    expect(encryption.status).toBe(204);
    expect(settings.status).toBe(204);
    expect(table.encryption.type).toBe('AWS_MANAGED');
    expect(table.warmThroughput).toMatchObject({
      readUnitsPerSecond: 14000,
      writeUnitsPerSecond: 4500,
    });
    expect(table.stream).toMatchObject({ enabled: true, viewType: 'NEW_AND_OLD_IMAGES' });
    expect(table.stream.arn).toContain(`table/${plainTable}/stream/`);
  });

  it('should show and raise the warm throughput of a global index', async () => {
    // Arrange
    await createTable({
      name: indexedTable,
      partitionKey: { name: 'pk', type: 'S' },
      globalIndexes: [{ name: 'by-status', partitionKey: { name: 'status', type: 'S' } }],
    });

    // Act
    const response = await sendDynamodb(`/tables/${indexedTable}`, 'PATCH', {
      indexWarmThroughput: [
        { indexName: 'by-status', readUnitsPerSecond: 15000, writeUnitsPerSecond: 6000 },
      ],
    });
    const table = await waitForTableActive(indexedTable);

    // Assert
    expect(response.status).toBe(204);
    expect(table.indexes[0]?.warmThroughput).toMatchObject({
      readUnitsPerSecond: 15000,
      writeUnitsPerSecond: 6000,
    });
  });

  it('should save, read and delete a resource-based policy', async () => {
    // Arrange
    const { arn } = await getTable(plainTable);
    const policy = readPolicy(accountId, arn, 'dynamodb:Query');

    // Act
    const saved = await sendDynamodb(`/tables/${plainTable}/policy`, 'PUT', { policy });
    const read = await sendDynamodb<{ policy: string | null }>(`/tables/${plainTable}/policy`);
    const deleted = await sendDynamodb(`/tables/${plainTable}/policy`, 'DELETE');
    const afterDelete = await sendDynamodb<{ policy: string | null }>(
      `/tables/${plainTable}/policy`,
    );

    // Assert
    expect(saved.status).toBe(204);
    expect(JSON.parse(read.body.policy ?? '{}')).toEqual(JSON.parse(policy));
    expect(deleted.status).toBe(204);
    expect(afterDelete.body.policy).toBeNull();
  });

  it('should refuse a policy that was built from one that changed elsewhere', async () => {
    // Arrange
    const path = `/tables/${plainTable}/policy`;
    const { arn } = await getTable(plainTable);
    const opened = (await sendDynamodb<object>(path)).body;
    const elsewhere = readPolicy(accountId, arn, 'dynamodb:Query');
    await sendDynamodb(path, 'PUT', { policy: elsewhere, loaded: opened });
    const mine = readPolicy(accountId, arn, 'dynamodb:GetItem');

    // Act
    const refused = await sendDynamodb(path, 'PUT', { policy: mine, loaded: opened });
    const current = await sendDynamodb<{ policy: string }>(path);
    const saved = await sendDynamodb(path, 'PUT', { policy: mine, loaded: current.body });
    const stored = await sendDynamodb<{ policy: string }>(path);
    await sendDynamodb(path, 'DELETE');

    // Assert
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
    expect(JSON.parse(current.body.policy)).toEqual(JSON.parse(elsewhere));
    expect(saved.status).toBe(204);
    expect(JSON.parse(stored.body.policy)).toEqual(JSON.parse(mine));
  });

  it('should save the edited attributes and keep what an application changed since', async () => {
    // Arrange
    const path = `/tables/${plainTable}/items`;
    const pk = { S: 'edited' };
    const loaded = {
      pk,
      text: { S: 'old' },
      visits: { N: '1' },
      note: { S: 'to remove' },
      map: { M: { list: { L: [{ N: '1' }, { NULL: true }] } } },
      binary: { B: 'AAEC/w==' },
    };
    const elsewhere = { ...loaded, visits: { N: '2' }, added: { S: 'elsewhere' } };
    const read = async () =>
      (await sendDynamodb<{ item: object }>(`${path}/get`, 'POST', { key: { pk } })).body.item;
    await sendDynamodb(path, 'PUT', { mode: 'create', item: loaded });
    await sendDynamodb(path, 'PUT', { mode: 'replace', item: elsewhere });
    const edited = {
      pk,
      text: { S: 'mine' },
      visits: loaded.visits,
      map: { M: { list: { L: [{ N: '1' }] } } },
      binary: loaded.binary,
    };

    // Act
    const saved = await sendDynamodb(path, 'PUT', { mode: 'replace', item: edited, loaded });
    const afterSave = await read();
    const refused = await sendDynamodb(path, 'PUT', {
      mode: 'replace',
      item: { ...loaded, visits: { N: '9' } },
      loaded,
    });

    // Assert
    expect(saved.status).toBe(204);
    expect(afterSave).toEqual({ ...edited, visits: { N: '2' }, added: { S: 'elsewhere' } });
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
    expect(await read()).toEqual(afterSave);
  });

  it('should change the read units and the tags of a table without undoing other changes', async () => {
    // Arrange
    const path = `/tables/${plainTable}`;
    await sendDynamodb(path, 'PATCH', {
      billingMode: 'PROVISIONED',
      readCapacity: 2,
      writeCapacity: 3,
    });
    await waitForTableActive(plainTable);
    await sendDynamodb(`${path}/tags`, 'PUT', { tags: { team: 'a', elsewhere: '1' } });

    // Act
    const capacity = await sendDynamodb(path, 'PATCH', { readCapacity: 4 });
    const tags = await sendDynamodb(`${path}/tags`, 'PUT', {
      tags: { team: 'b' },
      loaded: { team: 'a' },
    });
    const table = await waitForTableActive(plainTable);

    // Assert
    expect([capacity.status, tags.status]).toEqual([204, 204]);
    expect(table).toMatchObject({
      billingMode: 'PROVISIONED',
      readCapacity: 4,
      writeCapacity: 3,
      tags: { team: 'b', elsewhere: '1' },
    });
  });

  it('should explain why a policy the emulator refuses is wrong', async () => {
    // Act
    const response = await sendDynamodb<{ error: { message: string } }>(
      `/tables/${plainTable}/policy`,
      'PUT',
      { policy: '{"Version":"2012-10-17"}' },
    );

    // Assert
    expect(response.status).toBe(400);
    expect(response.body.error.message).toContain('Statement');
  });
});
