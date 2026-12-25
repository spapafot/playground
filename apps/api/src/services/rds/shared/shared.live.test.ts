import net from 'node:net';
import {
  CreateDBInstanceCommand,
  DeleteDBInstanceCommand,
  RDSClient,
  waitUntilDBInstanceAvailable,
} from '@aws-sdk/client-rds';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, listenerPorts, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { DbInstanceDto } from './rds-dtos.js';

const NAME_PREFIX = 'lc-rds-shared';
const PASSWORD = 'LcTest-Pass1';
// docker-compose.yml publishes the emulator's listener range on loopback
const WAIT_SECONDS = 20;
const SOCKET_TIMEOUT_MS = 5000;
// PostgreSQL's SSLRequest: length 8, then the request code 80877103
const POSTGRES_SSL_REQUEST = Buffer.from([0, 0, 0, 8, 0x04, 0xd2, 0x16, 0x2f]);
const MYSQL_PROTOCOL_V10 = 0x0a;
const MYSQL_HEADER_LENGTH = 4;

const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const rds = clients.provider('rds-live-test', (baseConfig) => new RDSClient(baseConfig));
const app = liveApp();
const created: string[] = [];

/** Sends `request` (if any) and resolves once the server has answered `length` bytes. */
function firstBytes(host: string, port: number, length: number, request?: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const socket = net.connect({ host, port });
    socket.setTimeout(SOCKET_TIMEOUT_MS, () => socket.destroy(new Error('socket timeout')));
    socket.once('connect', () => {
      if (request) socket.write(request);
    });
    // A server may send its first packet in more than one TCP segment
    socket.on('data', (data: Buffer) => {
      chunks.push(data);
      const received = Buffer.concat(chunks);
      if (received.length < length) return;
      socket.destroy();
      resolve(received);
    });
    socket.once('error', reject);
  });
}

async function createInstance(engine: string, username: string): Promise<string> {
  const id = uniqueName(`${NAME_PREFIX}-${engine}`);
  await rds().send(
    new CreateDBInstanceCommand({
      DBInstanceIdentifier: id,
      Engine: engine,
      DBInstanceClass: 'db.t3.micro',
      AllocatedStorage: 20,
      MasterUsername: username,
      MasterUserPassword: PASSWORD,
    }),
  );
  created.push(id);
  await waitUntilDBInstanceAvailable(
    { client: rds(), maxWaitTime: WAIT_SECONDS, minDelay: 1 },
    { DBInstanceIdentifier: id },
  );
  return id;
}

async function getInstance(id: string): Promise<DbInstanceDto> {
  const response = await app.request(`/api/rds/db-instances/${id}`);
  expect(response.status).toBe(200);
  return ((await response.json()) as { instance: DbInstanceDto }).instance;
}

describeLive('RDS shared routes (live)', () => {
  let postgresId: string;
  let mysqlId: string;

  beforeAll(async () => {
    postgresId = await createInstance('postgres', 'postgres');
    mysqlId = await createInstance('mysql', 'admin');
  });

  afterAll(async () => {
    for (const id of created) {
      await rds()
        .send(
          new DeleteDBInstanceCommand({
            DBInstanceIdentifier: id,
            SkipFinalSnapshot: true,
            DeleteAutomatedBackups: true,
          }),
        )
        .catch(() => undefined);
    }
  });

  it('should publish a PostgreSQL endpoint that answers the SSLRequest', async () => {
    const instance = await getInstance(postgresId);

    expect(instance.endpoint?.address).toBe('127.0.0.1');
    const port = instance.endpoint?.port ?? 0;
    expect(port).toBeGreaterThanOrEqual(listenerPorts.min);
    expect(port).toBeLessThanOrEqual(listenerPorts.max);
    const answer = await firstBytes(
      instance.endpoint?.address ?? '',
      port,
      1,
      POSTGRES_SSL_REQUEST,
    );
    // 'S': the server is willing to start TLS
    expect(answer.toString('latin1', 0, 1)).toBe('S');
  });

  it('should publish a MySQL endpoint that greets with protocol version 10', async () => {
    const instance = await getInstance(mysqlId);

    const greeting = await firstBytes(
      instance.endpoint?.address ?? '',
      instance.endpoint?.port ?? 0,
      MYSQL_HEADER_LENGTH + 1,
    );
    expect(greeting[MYSQL_HEADER_LENGTH]).toBe(MYSQL_PROTOCOL_V10);
  });

  it('should list both instances', async () => {
    const response = await app.request('/api/rds/db-instances');
    const { instances } = (await response.json()) as { instances: DbInstanceDto[] };

    expect(instances.map((instance) => instance.id)).toEqual(
      expect.arrayContaining([postgresId, mysqlId]),
    );
  });

  it('should keep a tag that was added since the form was opened', async () => {
    const { arn } = await getInstance(postgresId);
    const saveTags = (body: Record<string, unknown>) =>
      app.request('/api/rds/tags', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resourceArn: arn, ...body }),
      });
    const elsewhere = { key: 'elsewhere', value: '1' };
    const mine = { key: 'mine', value: '2' };
    await saveTags({ tags: [elsewhere] });

    const response = await saveTags({ tags: [mine], loaded: [] });

    expect(response.status).toBe(204);
    const read = await app.request(`/api/rds/tags?resourceArn=${encodeURIComponent(arn)}`);
    const { tags } = (await read.json()) as { tags: (typeof mine)[] };
    expect(tags).toEqual(expect.arrayContaining([elsewhere, mine]));
    expect(tags).toHaveLength(2);
  });

  it('should list the default versions of the served engines', async () => {
    const response = await app.request('/api/rds/engine-versions?engine=postgres');
    const { versions } = (await response.json()) as {
      versions: { version: string; isDefault: boolean }[];
    };

    expect(versions.filter((version) => version.isDefault)).toHaveLength(1);
  });
});
