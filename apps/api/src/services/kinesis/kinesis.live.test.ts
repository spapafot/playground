import { KinesisClient, PutRecordsCommand } from '@aws-sdk/client-kinesis';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { StreamConsumerDto } from './consumers-service.js';
import type { RecordsPageDto, ShardDto } from './records-service.js';
import type { DataStreamDetailsDto } from './streams-service.js';

const TIMEOUT_MS = 60_000;
const WAIT = { timeout: 15_000, interval: 250 };
/** For CloudWatch, which gets the numbers of a minute after it. */
const METRICS_WAIT = { timeout: 50_000, interval: 1000 };
const HOUR_MS = 3_600_000;
const READ_PAUSE_MS = 250;

const app = liveApp();
const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const getKinesis = clients.provider('live-kinesis', (base) => new KinesisClient(base));

const name = uniqueName('pg-kin-live');
const createdStreams: string[] = [];

async function call(method: string, path: string, body?: unknown): Promise<Response> {
  return app.request(`/api/kinesis${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function send<Body = void>(method: string, path: string, body?: unknown): Promise<Body> {
  const response = await call(method, path, body);
  const text = await response.text();
  expect(response.ok, `${method} ${path}: ${response.status} ${text}`).toBe(true);
  return (text ? JSON.parse(text) : undefined) as Body;
}

const streamPath = (rest = '') => `/streams/${name}${rest}`;

async function readStream(streamName = name): Promise<DataStreamDetailsDto> {
  return (await send<{ stream: DataStreamDetailsDto }>('GET', `/streams/${streamName}`)).stream;
}

/** Kinesis takes the next change only once the stream is active again. */
async function readActiveStream(streamName = name): Promise<DataStreamDetailsDto> {
  return vi.waitFor(async () => {
    const stream = await readStream(streamName);
    expect(stream.status).toBe('ACTIVE');
    return stream;
  }, WAIT);
}

async function createStream(streamName: string, settings: object): Promise<void> {
  createdStreams.push(streamName);
  await send('POST', '/streams', { name: streamName, ...settings });
  await readActiveStream(streamName);
}

const putRecords = (...texts: Array<string | Uint8Array>) =>
  getKinesis().send(
    new PutRecordsCommand({
      StreamName: name,
      Records: texts.map((data) => ({
        PartitionKey: 'visitor',
        Data: typeof data === 'string' ? new TextEncoder().encode(data) : data,
      })),
    }),
  );

/** A shard takes five reads a second, so each one waits a little. */
async function read(position: unknown): Promise<RecordsPageDto> {
  await new Promise((resolve) => setTimeout(resolve, READ_PAUSE_MS));
  return send<RecordsPageDto>('POST', streamPath('/records/read'), position);
}

const textsOf = (page: RecordsPageDto) =>
  page.records.map(({ data }) => Buffer.from(data, 'base64').toString('utf8'));

describeLive('Kinesis data streams against the emulator', () => {
  beforeAll(async () => {
    await createStream(name, {
      capacityMode: 'PROVISIONED',
      shardCount: 1,
      maxRecordSizeKib: 2048,
      tags: { team: 'web' },
    });
  }, TIMEOUT_MS);

  afterAll(async () => {
    for (const streamName of createdStreams) await call('DELETE', `/streams/${streamName}`);
  }, TIMEOUT_MS);

  it('should create a stream with its settings and list it', async () => {
    expect(await readStream()).toMatchObject({
      capacityMode: 'PROVISIONED',
      openShardCount: 1,
      maxRecordSizeKib: 2048,
      recordDistribution: null,
      retentionHours: 24,
      encryptionKeyId: null,
      tags: { team: 'web' },
    });
    const { streams } = await send<{ streams: Array<{ name: string }> }>('GET', '/streams');
    expect(streams.map((stream) => stream.name)).toContain(name);
  });

  it(
    'should read what was put, from each starting position',
    async () => {
      const {
        shards: [shard],
      } = await send<{ shards: ShardDto[] }>('GET', streamPath('/shards'));
      const shardId = shard?.id ?? '';
      const latest = await read({ shardId, startingPosition: 'LATEST' });
      expect(latest.records).toEqual([]);

      await putRecords('first', new Uint8Array([0, 255, 1]));
      const fromOldest = await vi.waitFor(async () => {
        const page = await read({ shardId, startingPosition: 'TRIM_HORIZON' });
        expect(page.records).toHaveLength(2);
        return page;
      }, WAIT);
      expect(textsOf(fromOldest)[0]).toBe('first');
      expect(fromOldest.records[1]?.data).toBe(Buffer.from([0, 255, 1]).toString('base64'));

      // "Latest" goes on from the time when it was asked for
      const sinceLatest = await read({ iterator: latest.nextIterator });
      expect(sinceLatest.records).toHaveLength(2);

      const [first, second] = fromOldest.records;
      const at = { shardId, sequenceNumber: first?.sequenceNumber };
      const fromFirst = await read({ ...at, startingPosition: 'AT_SEQUENCE_NUMBER' });
      const afterFirst = await read({ ...at, startingPosition: 'AFTER_SEQUENCE_NUMBER' });
      expect(fromFirst.records).toHaveLength(2);
      expect(afterFirst.records.map((record) => record.sequenceNumber)).toEqual([
        second?.sequenceNumber,
      ]);

      const arrivedAt = first?.arrivedAt ?? '';
      const fromTime = await read({
        shardId,
        startingPosition: 'AT_TIMESTAMP',
        timestamp: arrivedAt,
      });
      const fromLater = await read({
        shardId,
        startingPosition: 'AT_TIMESTAMP',
        timestamp: new Date(Date.parse(arrivedAt) + HOUR_MS).toISOString(),
      });
      expect(fromTime.records).toHaveLength(2);
      expect(fromLater.records).toEqual([]);

      await putRecords('third');
      const next = await read({ iterator: fromOldest.nextIterator });
      expect(textsOf(next)).toEqual(['third']);
    },
    TIMEOUT_MS,
  );

  it(
    'should change one setting after the other',
    async () => {
      await send('PUT', streamPath('/max-record-size'), { value: 4096, loaded: 2048 });
      await readActiveStream();
      await send('PUT', streamPath('/retention-period'), { value: 168, loaded: 24 });
      await readActiveStream();
      await send('PUT', streamPath('/retention-period'), { value: 48, loaded: 168 });
      await readActiveStream();
      await send('PUT', streamPath('/shard-level-metrics'), {
        value: ['IncomingBytes', 'OutgoingBytes'],
        loaded: [],
      });
      await readActiveStream();
      await send('PUT', streamPath('/encryption'), { value: 'alias/aws/kinesis', loaded: null });
      await readActiveStream();
      await send('PUT', streamPath('/shard-count'), { value: 2, loaded: 1 });
      await readActiveStream();
      await send('PUT', streamPath('/tags'), { tags: { stage: 'test' }, loaded: { team: 'web' } });

      expect(await readActiveStream()).toMatchObject({
        maxRecordSizeKib: 4096,
        retentionHours: 48,
        encryptionKeyId: 'alias/aws/kinesis',
        openShardCount: 2,
        tags: { stage: 'test' },
      });
      expect((await readStream()).shardLevelMetrics.sort()).toEqual([
        'IncomingBytes',
        'OutgoingBytes',
      ]);

      await send('PUT', streamPath('/encryption'), { value: null, loaded: 'alias/aws/kinesis' });
      expect((await readActiveStream()).encryptionKeyId).toBeNull();
      const { shards } = await send<{ shards: ShardDto[] }>('GET', streamPath('/shards'));
      expect(shards.some(({ isClosed }) => isClosed)).toBe(true);
    },
    TIMEOUT_MS,
  );

  it('should not overwrite a setting that was changed since the form was opened', async () => {
    const response = await call('PUT', streamPath('/max-record-size'), {
      value: 3072,
      loaded: 1024,
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
  });

  it(
    'should switch a stream to on-demand and set how its records are spread',
    async () => {
      const onDemandName = `${name}-od`;
      await createStream(onDemandName, { capacityMode: 'PROVISIONED', shardCount: 1 });
      await send('PUT', `/streams/${onDemandName}/capacity-mode`, {
        value: 'ON_DEMAND',
        loaded: 'PROVISIONED',
      });
      expect(await readActiveStream(onDemandName)).toMatchObject({
        capacityMode: 'ON_DEMAND',
        recordDistribution: 'USER_PARTITION_KEY',
      });
      await send('PUT', `/streams/${onDemandName}/record-distribution`, {
        value: 'AUTO',
        loaded: 'USER_PARTITION_KEY',
      });

      expect((await readActiveStream(onDemandName)).recordDistribution).toBe('AUTO');
    },
    TIMEOUT_MS,
  );

  it(
    'should register a consumer, share it and the stream, and take both back',
    async () => {
      const { arn } = await readActiveStream();
      await send('POST', streamPath('/consumers'), { name: 'reports' });
      const consumer = await vi.waitFor(async () => {
        const { consumers } = await send<{ consumers: StreamConsumerDto[] }>(
          'GET',
          streamPath('/consumers'),
        );
        expect(consumers).toMatchObject([{ name: 'reports', status: 'ACTIVE' }]);
        return consumers[0];
      }, WAIT);
      const consumerArn = consumer?.arn ?? '';
      const consumerPath = streamPath(`/consumers/${consumerArn.split('/').at(-1)}`);
      const policyFor = (resource: string, action: string) =>
        JSON.stringify({
          Version: '2012-10-17',
          Statement: [
            {
              Effect: 'Allow',
              Principal: { AWS: 'arn:aws:iam::000000000000:root' },
              Action: action,
              Resource: resource,
            },
          ],
        });

      const streamPolicy = policyFor(arn, 'kinesis:GetRecords');
      await send('PUT', streamPath('/policy'), { policy: streamPolicy, loaded: null });
      const consumerPolicy = policyFor(consumerArn, 'kinesis:SubscribeToShard');
      await send('PUT', `${consumerPath}/policy`, { policy: consumerPolicy, loaded: null });
      const { policy } = await send<{ policy: string }>('GET', streamPath('/policy'));
      expect(JSON.parse(policy)).toEqual(JSON.parse(streamPolicy));

      await send('DELETE', `${consumerPath}/policy`);
      await send('DELETE', streamPath('/policy'));
      expect(await send('GET', streamPath('/policy'))).toEqual({ policy: null });
      await send('DELETE', consumerPath);
      await vi.waitFor(async () => {
        expect(await send('GET', streamPath('/consumers'))).toEqual({ consumers: [] });
      }, WAIT);
    },
    TIMEOUT_MS,
  );

  it(
    'should graph what was written',
    async () => {
      await putRecords('counted');

      await vi.waitFor(async () => {
        const now = Date.now();
        const query = `startTime=${now - HOUR_MS}&endTime=${now}&period=60`;
        const { metrics } = await send<{
          metrics: Array<{ id: string; points: unknown[] }>;
        }>('GET', streamPath(`/metrics?${query}`));
        expect(metrics.find(({ id }) => id === 'incomingRecords')?.points).not.toHaveLength(0);
      }, METRICS_WAIT);
    },
    TIMEOUT_MS,
  );

  it('should delete a stream together with its consumers', async () => {
    const goneName = `${name}-gone`;
    await createStream(goneName, { capacityMode: 'ON_DEMAND' });
    await send('POST', `/streams/${goneName}/consumers`, { name: 'reports' });
    await send('DELETE', `/streams/${goneName}`);

    await vi.waitFor(async () => {
      expect((await call('GET', `/streams/${goneName}`)).status).toBe(404);
    }, WAIT);
  });
});
