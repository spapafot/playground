import { gunzipSync } from 'node:zlib';
import {
  CloudWatchLogsClient,
  CreateDeliveryCommand,
  DeleteDeliveryCommand,
  DeleteDeliveryDestinationCommand,
  DeleteDeliverySourceCommand,
  DescribeDeliveryDestinationsCommand,
  DescribeDeliverySourcesCommand,
  PutDeliveryDestinationCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutBucketOwnershipControlsCommand,
} from '@aws-sdk/client-s3';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  ask,
  expectOk,
  getDistribution,
  LIVE_PREFIX,
  LIVE_TIMEOUT_MS,
  liveClients,
  LiveSite,
  send,
  waitFor,
  waitUntilDeployed,
} from '../live-site.js';
import type { LogDeliveryDto } from './log-deliveries-service.js';

const getLogs = liveClients.provider(
  'live-cloudfront-logs',
  (base) => new CloudWatchLogsClient(base),
);
const site = new LiveSite({ 'index.html': 'home' });
const logBucket = uniqueName(`${LIVE_PREFIX}-logs`);
const logBucketDomain = `${logBucket}.s3.amazonaws.com`;

async function listKeys(prefix = ''): Promise<string[]> {
  const { Contents: contents = [] } = await liveClients
    .s3()
    .send(new ListObjectsV2Command({ Bucket: logBucket, Prefix: prefix }));
  return contents.map(({ Key: key = '' }) => key);
}

/** The first log file below a prefix that has the text, with its key. */
function waitForLog(prefix: string, text: string) {
  return waitFor(`a log below ${prefix} with ${text}`, async () => {
    for (const key of await listKeys(prefix)) {
      const { Body: body } = await liveClients
        .s3()
        .send(new GetObjectCommand({ Bucket: logBucket, Key: key }));
      const content = gunzipSync((await body?.transformToByteArray()) ?? new Uint8Array());
      if (content.toString().includes(text)) return { key, content: content.toString() };
    }
    return undefined;
  });
}

async function namesOf(distributionId: string) {
  const { deliverySources = [] } = await getLogs().send(new DescribeDeliverySourcesCommand({}));
  const { deliveryDestinations = [] } = await getLogs().send(
    new DescribeDeliveryDestinationsCommand({}),
  );
  return [...deliverySources, ...deliveryDestinations]
    .map(({ name = '' }) => name)
    .filter((name) => name.includes(distributionId));
}

describeLive('CloudFront access logs against the live emulator', () => {
  let id: string;
  let address: string;

  beforeAll(async () => {
    await site.setUp();
    const s3 = liveClients.s3();
    await s3.send(new CreateBucketCommand({ Bucket: logBucket }));
    id = await site.createDistribution();
    address = (await waitUntilDeployed(id)).domainName;
  }, LIVE_TIMEOUT_MS);

  afterAll(async () => {
    await site.tearDown();
    const s3 = liveClients.s3();
    for (const Key of await listKeys()) {
      await s3.send(new DeleteObjectCommand({ Bucket: logBucket, Key }));
    }
    await s3.send(new DeleteBucketCommand({ Bucket: logBucket }));
  }, LIVE_TIMEOUT_MS);

  const deliveries = async (): Promise<LogDeliveryDto[]> =>
    (await expectOk('GET', `/distributions/${id}/log-deliveries`)).logDeliveries;

  it(
    'should write the chosen fields of a request to the bucket, and follow a change',
    async () => {
      const path = `/distributions/${id}/log-deliveries`;
      const base = { bucketName: logBucket, fieldDelimiter: '\t', isHiveCompatible: false };
      await expectOk('POST', path, {
        ...base,
        prefix: 'first',
        fields: ['date', 'time', 'cs-uri-stem', 'sc-status'],
        suffixPath: '',
        outputFormat: 'plain',
      });
      await expectOk('POST', path, {
        ...base,
        prefix: 'second',
        fields: ['date', 'time', 'cs-uri-stem'],
        fieldDelimiter: '',
        suffixPath: 'of-{distribution_id}/{yyyy}',
        outputFormat: 'json',
      });

      const stored = await deliveries();
      expect(stored.map(({ destinationArn }) => destinationArn)).toEqual([
        `arn:aws:s3:::${logBucket}/first`,
        `arn:aws:s3:::${logBucket}/second`,
      ]);
      expect(stored[0]?.suffixPath).toBe('{region}/{distribution_id}/{yyyy}/{MM}/{dd}/{HH}/');
      await ask(address, '/index.html');
      const plain = await waitForLog('first/', '/index.html');
      expect(plain.content).toMatch(/^\S+\t\S+\t\/index\.html\t200\s*$/);
      const json = await waitForLog('second/', '/index.html');
      expect(json.key).toContain(`/of-${id}/${new Date().getUTCFullYear()}/`);
      expect(Object.keys(JSON.parse(json.content))).toEqual(['date', 'time', 'cs-uri-stem']);

      const { fields, fieldDelimiter, suffixPath, isHiveCompatible } = stored[0]!;
      const loaded = { fields, fieldDelimiter, suffixPath, isHiveCompatible };
      const change = { ...loaded, fields: ['date', 'time', 'cs-uri-stem'], fieldDelimiter: ',' };
      await expectOk('PUT', `${path}/${stored[0]?.id}`, { ...change, loaded });
      await ask(address, '/other');
      expect((await waitForLog('first/', '/other')).content).toMatch(/^\S+,\S+,\/other\s*$/);

      await expectOk('DELETE', `${path}/${stored[0]?.id}`);
      expect(await deliveries()).toHaveLength(1);
      expect(await namesOf(id)).toHaveLength(2);
    },
    LIVE_TIMEOUT_MS,
  );

  it(
    'should write legacy logs with cookies to a bucket that allows ACLs',
    async () => {
      const { legacyLogging: loaded } = await getDistribution(id);
      const change = {
        isEnabled: true,
        bucket: logBucketDomain,
        prefix: 'old/',
        includesCookies: true,
      };
      const save = () => send('PUT', `/distributions/${id}/legacy-logging`, { ...change, loaded });
      const refused = await save();
      expect(refused.status).toBe(400);
      expect(refused.body.error.message).toContain('does not enable ACL access');
      await liveClients.s3().send(
        new PutBucketOwnershipControlsCommand({
          Bucket: logBucket,
          OwnershipControls: { Rules: [{ ObjectOwnership: 'BucketOwnerPreferred' }] },
        }),
      );

      expect((await save()).status).toBe(204);
      await waitUntilDeployed(id);
      expect((await getDistribution(id)).legacyLogging).toEqual(change);
      await ask(address, '/with-cookie', { cookie: 'theme=dark' });
      expect((await waitForLog('old/', '/with-cookie')).content).toContain('theme=dark');
    },
    LIVE_TIMEOUT_MS,
  );

  it(
    'should delete its own log destinations with the distribution, and no others',
    async () => {
      // Arrange: a delivery that somebody else connected to the source of Playground
      const source = `CreatedByCloudFront-${id}`;
      const name = uniqueName(LIVE_PREFIX);
      const { deliveryDestination } = await getLogs().send(
        new PutDeliveryDestinationCommand({
          name,
          deliveryDestinationConfiguration: { destinationResourceArn: `arn:aws:s3:::${logBucket}` },
        }),
      );
      const { delivery } = await getLogs().send(
        new CreateDeliveryCommand({
          deliverySourceName: source,
          deliveryDestinationArn: deliveryDestination?.arn,
        }),
      );
      expect(await namesOf(id)).toHaveLength(2);
      expect((await deliveries()).map((stored) => stored.foreignDestinationName)).toEqual(
        expect.arrayContaining([null, name]),
      );

      // Act
      await expectOk('PUT', `/distributions/${id}/state`, { isEnabled: false });
      await waitUntilDeployed(id);
      await expectOk('DELETE', `/distributions/${id}`);

      // Assert: only the source that the other delivery uses is still there
      expect(await namesOf(id)).toEqual([source]);
      await getLogs().send(new DeleteDeliveryCommand({ id: delivery?.id }));
      await getLogs().send(new DeleteDeliveryDestinationCommand({ name }));
      await getLogs().send(new DeleteDeliverySourceCommand({ name: source }));
    },
    LIVE_TIMEOUT_MS,
  );
});
