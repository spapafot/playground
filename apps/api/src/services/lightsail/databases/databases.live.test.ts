import net from 'node:net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { DatabaseSnapshotSummary } from './database-snapshots-service.js';
import type {
  DatabaseEvent,
  DatabaseLogPage,
  DatabaseSummary,
  MasterPassword,
} from './databases-service.js';

const PASSWORD = 'LcTest-Pass1';
const POLL_INTERVAL_MS = 150;
const SETTLE_TIMEOUT_MS = 10_000;
const GREETING_TIMEOUT_MS = 3000;
const MYSQL_HEADER_LENGTH = 4;

const app = liveApp();
const databaseName = uniqueName('lc-ls-db');
const copyName = `${databaseName}-copy`;
const snapshotName = `${databaseName}-snap`;
const finalSnapshotName = `${databaseName}-final`;

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/lightsail${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? (JSON.parse(text) as Record<string, unknown>) : null,
  };
}

async function getDatabase(name: string): Promise<DatabaseSummary | null> {
  const response = await call(`/databases/${name}`);
  return response.status === 404 ? null : (response.body?.database as DatabaseSummary);
}

/** Polls until `read` answers something `isDone` accepts; the emulator settles in ~530 ms. */
async function waitFor<Value>(
  read: () => Promise<Value>,
  isDone: (value: Value) => boolean,
): Promise<Value> {
  const deadline = Date.now() + SETTLE_TIMEOUT_MS;
  for (;;) {
    const value = await read();
    if (isDone(value) || Date.now() > deadline) return value;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

const waitForState = (name: string, state: string) =>
  waitFor(
    () => getDatabase(name),
    (database) => database?.state === state,
  );

/**
 * The first packet the engine sends on connect: MySQL's greeting names the server version. A
 * packet starts with a 3-byte little-endian length and a sequence byte, and can arrive in parts.
 */
function readGreeting(host: string, port: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, host);
    let received = Buffer.alloc(0);
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error(`No greeting from ${host}:${port}`));
    }, GREETING_TIMEOUT_MS);
    socket.on('data', (data) => {
      received = Buffer.concat([received, Buffer.from(data)]);
      if (received.length < MYSQL_HEADER_LENGTH) return;
      if (received.length < MYSQL_HEADER_LENGTH + received.readUIntLE(0, 3)) return;
      clearTimeout(timer);
      socket.destroy();
      resolve(received.subarray(MYSQL_HEADER_LENGTH).toString('latin1'));
    });
    socket.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

describeLive('Lightsail databases (live emulator)', () => {
  beforeAll(async () => {
    const response = await call('/databases', 'POST', {
      name: databaseName,
      blueprintId: 'mysql_8_4',
      bundleId: 'micro_2_0',
      availabilityZone: 'us-east-1b',
      masterUsername: 'dbmasteruser',
      masterDatabaseName: 'dbmaster',
      tags: [{ key: 'env', value: 'live' }, { key: 'solo' }],
    });
    expect(response.status).toBe(201);
    await waitForState(databaseName, 'available');
  });

  afterAll(async () => {
    for (const name of [databaseName, copyName]) {
      await call(`/databases/${name}`, 'DELETE', { skipFinalSnapshot: true });
    }
    for (const name of [snapshotName, finalSnapshotName]) {
      await call(`/database-snapshots/${name}`, 'DELETE');
    }
  });

  it('should list the new database with its loopback endpoint, zone and tags', async () => {
    // Act
    const response = await call('/databases');

    // Assert
    const databases = response.body?.databases as DatabaseSummary[];
    const database = databases.find((candidate) => candidate.name === databaseName);
    expect(database).toMatchObject({
      engine: 'mysql',
      engineVersion: '8.4.11',
      bundleId: 'micro_2_0',
      state: 'available',
      location: { availabilityZone: 'us-east-1b' },
      masterUsername: 'dbmasteruser',
      masterDatabaseName: 'dbmaster',
      endpoint: { address: '127.0.0.1', emulatorAddress: '0.0.0.0' },
      tags: [
        { key: 'env', value: 'live' },
        { key: 'solo', value: null },
      ],
    });
  });

  it('should answer the generated password and greet a client on the endpoint port', async () => {
    // Arrange
    const database = await getDatabase(databaseName);
    if (!database?.endpoint) throw new Error('The database has no endpoint');

    // Act
    const password = await call(`/databases/${databaseName}/password`);
    const greeting = await readGreeting(database.endpoint.address, database.endpoint.port);

    // Assert
    expect((password.body?.password as MasterPassword).value.length).toBeGreaterThanOrEqual(8);
    expect(greeting).toContain('8.4.11');
  });

  it('should apply public mode, backups and a new password, and record the changes', async () => {
    // Act
    const update = await call(`/databases/${databaseName}`, 'PATCH', {
      publiclyAccessible: true,
      backupRetentionEnabled: false,
      preferredBackupWindow: '03:00-03:30',
      preferredMaintenanceWindow: 'Wed:04:00-Wed:04:30',
    });
    const passwordChange = await call(`/databases/${databaseName}`, 'PATCH', {
      masterUserPassword: PASSWORD,
    });
    const database = await waitFor(
      () => getDatabase(databaseName),
      (candidate) => candidate?.publiclyAccessible === true,
    );
    const current = await call(`/databases/${databaseName}/password`);
    const previous = await call(`/databases/${databaseName}/password?version=PREVIOUS`);
    const events = await waitFor(
      async () =>
        ((await call(`/databases/${databaseName}/events`)).body?.events ?? []) as DatabaseEvent[],
      (list) => list.some((event) => event.message.includes('masterUserPassword')),
    );

    // Assert
    expect(update.status).toBe(204);
    expect(passwordChange.status).toBe(204);
    expect(database).toMatchObject({
      publiclyAccessible: true,
      backupRetentionEnabled: false,
      preferredBackupWindow: '03:00-03:30',
      preferredMaintenanceWindow: 'Wed:04:00-Wed:04:30',
    });
    expect((current.body?.password as MasterPassword).value).toBe(PASSWORD);
    expect(previous.status).toBe(200);
    expect(events.map((event) => event.message)).toContain('Database created');
  });

  it('should list the MySQL log streams and read the error log forward', async () => {
    // Act
    const streams = await call(`/databases/${databaseName}/log-streams`);
    const firstPage = await call(
      `/databases/${databaseName}/log-events?stream=${encodeURIComponent('error/mysql-error.log')}`,
    );
    const page = firstPage.body as unknown as DatabaseLogPage;
    const nextPage = await call(
      `/databases/${databaseName}/log-events?stream=${encodeURIComponent('error/mysql-error.log')}&token=${encodeURIComponent(page.nextForwardToken ?? '')}`,
    );

    // Assert
    expect(streams.body?.logStreams).toEqual([
      'error/mysql-error-running.log',
      'error/mysql-error.log',
      'general/mysql-general.log',
      'slowquery/mysql-slowquery.log',
    ]);
    expect(page.events.map((event) => event.message)).toContain('Database created');
    expect(nextPage.status).toBe(200);
  });

  it('should refuse a reboot while the database is stopped, then start it again', async () => {
    // Act
    const stop = await call(`/databases/${databaseName}/stop`, 'POST');
    await waitForState(databaseName, 'stopped');
    const reboot = await call(`/databases/${databaseName}/reboot`, 'POST');
    const start = await call(`/databases/${databaseName}/start`, 'POST');
    const started = await waitForState(databaseName, 'available');

    // Assert
    expect(stop.status).toBe(204);
    expect(reboot.status).toBe(409);
    expect(start.status).toBe(204);
    expect(started?.state).toBe('available');
  });

  it('should take a snapshot and create a database from it in another zone', async () => {
    // Act
    const snapshot = await call(`/databases/${databaseName}/snapshots`, 'POST', {
      snapshotName,
      tags: [{ key: 'env', value: 'live' }],
    });
    const available = await waitFor(
      async () =>
        (await call(`/database-snapshots/${snapshotName}`)).body
          ?.snapshot as DatabaseSnapshotSummary,
      (candidate) => candidate.state === 'available',
    );
    const copyResponse = await call('/databases', 'POST', {
      name: copyName,
      snapshotName,
      bundleId: 'micro_2_0',
      availabilityZone: 'us-east-1c',
    });
    const copy = await waitForState(copyName, 'available');

    // Assert
    expect(snapshot.status).toBe(201);
    expect(available).toMatchObject({ fromDatabaseName: databaseName, engine: 'mysql' });
    expect(copyResponse.status).toBe(201);
    expect(copy).toMatchObject({
      engine: 'mysql',
      masterUsername: 'dbmasteruser',
      location: { availabilityZone: 'us-east-1c' },
    });
  });

  it('should delete a database with a final snapshot', async () => {
    // Act
    const deleted = await call(`/databases/${copyName}`, 'DELETE', { finalSnapshotName });
    const gone = await waitFor(
      () => getDatabase(copyName),
      (database) => database === null,
    );
    const final = await waitFor(
      async () => (await call(`/database-snapshots/${finalSnapshotName}`)).status,
      (status) => status === 200,
    );

    // Assert
    expect(deleted.status).toBe(204);
    expect(gone).toBeNull();
    expect(final).toBe(200);
  });

  it('should answer 404 for a missing database and snapshot', async () => {
    // Act
    const database = await call(`/databases/${databaseName}-missing`);
    const snapshot = await call(`/database-snapshots/${databaseName}-missing`, 'DELETE');

    // Assert
    expect(database.status).toBe(404);
    expect(snapshot.status).toBe(404);
  });
});
