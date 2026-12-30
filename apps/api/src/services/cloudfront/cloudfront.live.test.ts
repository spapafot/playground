import http from 'node:http';
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { BehaviorSettings } from './behaviors/behavior-settings.js';
import type { DistributionDetailDto } from './distributions/distribution-mappers.js';
import type { OriginSettings } from './origins/origin-settings.js';
import type { PolicyOptions } from './policies/policies-service.js';

const TEST_TIMEOUT_MS = 60_000;
const DEPLOY_TIMEOUT_MS = 20_000;
const POLL_INTERVAL_MS = 300;
const ALMOST_FULL_POLICY_LENGTH = 20_300;
const PREFIX = 'pg-cf-live';
const bucketName = uniqueName(PREFIX);
const DOMAIN = `${bucketName}.s3.us-east-1.amazonaws.com`;
const OBJECTS = { 'index.html': 'home', 'images/logo.txt': 'logo', 'old/page.txt': 'old page' };

const s3 = new ClientFactory(loadConfig(), new EmulatorConnection(loadConfig())).s3;
const app = liveApp();
const distributionIds: string[] = [];
const accessControlIds: string[] = [];

async function send(method: string, path: string, body?: unknown) {
  const response = await app.request(`/api/cloudfront${path}`, {
    method,
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : undefined };
}

async function expectOk(method: string, path: string, body?: unknown) {
  const response = await send(method, path, body);
  expect(response.status, JSON.stringify(response.body)).toBeLessThan(300);
  return response.body;
}

async function getDistribution(id: string): Promise<DistributionDetailDto> {
  return (await expectOk('GET', `/distributions/${id}`)).distribution;
}

async function waitFor<Result>(what: string, read: () => Promise<Result | undefined>) {
  const deadline = Date.now() + DEPLOY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const result = await read();
    if (result !== undefined) return result;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`Timed out while waiting for ${what}`);
}

/** The state of the page and the one of the edge aren't changed in the same moment. */
function waitUntilDeployed(id: string): Promise<DistributionDetailDto> {
  return waitFor('the distribution to be deployed', async () => {
    const distribution = await getDistribution(id);
    return distribution.status === 'Deployed' ? distribution : undefined;
  });
}

function ask(domainName: string, path: string) {
  return new Promise<{ status: number; body: string; cache: string }>((resolve, reject) => {
    http
      .get(`http://${domainName}${path}`, (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => (body += chunk));
        response.on('end', () =>
          resolve({
            status: response.statusCode ?? 0,
            body,
            cache: String(response.headers['x-cache'] ?? ''),
          }),
        );
      })
      .on('error', reject);
  });
}

function waitForAnswer(domainName: string, path: string, status: number) {
  return waitFor(`${path} to answer ${status}`, async () => {
    const answer = await ask(domainName, path);
    return answer.status === status ? answer : undefined;
  });
}

const origin: OriginSettings = {
  id: 'bucket',
  kind: 's3',
  domainName: DOMAIN,
  path: '',
  originAccessControlId: null,
  originAccessIdentity: null,
  customHeaders: [],
  shieldRegion: null,
  connectionAttempts: 3,
  connectionTimeout: 10,
  responseTimeout: 30,
  responseCompletionTimeout: null,
  protocolPolicy: null,
  httpPort: null,
  httpsPort: null,
  sslProtocols: [],
  keepAliveTimeout: null,
  ipAddressType: null,
  httpVersion: null,
};

async function createInput(domainName: string, grantsOriginAccess: boolean) {
  const policies: PolicyOptions = await expectOk('GET', '/policy-options');
  const cachePolicyId = policies.cachePolicies.find(
    (policy) => policy.name === 'Managed-CachingOptimized',
  )?.id;
  const behavior: BehaviorSettings = {
    pathPattern: null,
    targetOriginId: origin.id,
    isCompressed: true,
    viewerProtocolPolicy: 'allow-all',
    allowedMethods: ['GET', 'HEAD'],
    cachedMethods: ['GET', 'HEAD'],
    cachePolicyId: cachePolicyId ?? '',
    originRequestPolicyId: null,
    responseHeadersPolicyId: null,
    legacyCache: null,
    isSmoothStreaming: false,
  };
  return {
    name: `${PREFIX}-shop`,
    description: PREFIX,
    tags: {},
    origin: { ...origin, domainName },
    behavior,
    grantsOriginAccess,
  };
}

async function createDistribution(grantsOriginAccess: boolean): Promise<string> {
  const input = await createInput(DOMAIN, grantsOriginAccess);
  const { distribution } = await expectOk('POST', '/distributions', input);
  distributionIds.push(distribution.id);
  const created = await getDistribution(distribution.id);
  const accessControlId = created.origins[0]?.originAccessControlId;
  if (accessControlId) accessControlIds.push(accessControlId);
  return distribution.id;
}

beforeAll(async () => {
  await s3().send(new CreateBucketCommand({ Bucket: bucketName }));
  for (const [Key, Body] of Object.entries(OBJECTS)) {
    await s3().send(
      new PutObjectCommand({ Bucket: bucketName, Key, Body, ContentType: 'text/plain' }),
    );
  }
}, TEST_TIMEOUT_MS);

afterAll(async () => {
  for (const id of distributionIds) {
    if ((await send('GET', `/distributions/${id}`)).status !== 200) continue;
    await send('PUT', `/distributions/${id}/state`, { isEnabled: false });
    await send('DELETE', `/distributions/${id}`);
  }
  for (const id of accessControlIds) await send('DELETE', `/origin-access-controls/${id}`);
  for (const Key of Object.keys(OBJECTS)) {
    await s3().send(new DeleteObjectCommand({ Bucket: bucketName, Key }));
  }
  await s3().send(new DeleteBucketCommand({ Bucket: bucketName }));
}, TEST_TIMEOUT_MS);

/** What a failed create left behind for the bucket. */
async function leftovers(bucket: string) {
  const { distributions } = await expectOk('GET', '/distributions');
  const { originAccessControls } = await expectOk('GET', '/origin-access-controls');
  return {
    distributions: distributions.filter(({ originDomainNames }: { originDomainNames: string[] }) =>
      originDomainNames.some((domainName) => domainName.startsWith(`${bucket}.`)),
    ),
    accessControls: originAccessControls.filter(({ name }: { name: string }) =>
      name.startsWith(`oac-${bucket}`),
    ),
  };
}

/** A policy with no room for one more statement: S3 takes up to 20 KB. */
function fullPolicy(bucket: string): string {
  const Resource: string[] = [];
  const toText = () =>
    JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: 'arn:aws:iam::000000000000:root' },
          Action: 's3:GetObject',
          Resource,
        },
      ],
    });
  while (toText().length < ALMOST_FULL_POLICY_LENGTH) {
    Resource.push(`arn:aws:s3:::${bucket}/${Resource.length}/${'x'.repeat(50)}`);
  }
  return toText();
}

describeLive('CloudFront (live)', () => {
  it(
    'should leave nothing behind when the new distribution cannot be let into its bucket',
    async () => {
      // Arrange
      const missingBucket = uniqueName(`${PREFIX}-none`);
      const fullBucket = uniqueName(`${PREFIX}-full`);
      await s3().send(new CreateBucketCommand({ Bucket: fullBucket }));
      try {
        await s3().send(
          new PutBucketPolicyCommand({ Bucket: fullBucket, Policy: fullPolicy(fullBucket) }),
        );
        for (const [bucket, status, code] of [
          [missingBucket, 404, 'NoSuchBucket'],
          [fullBucket, 400, 'MalformedPolicy'],
        ] as const) {
          // Act
          const domainName = `${bucket}.s3.us-east-1.amazonaws.com`;
          const answer = await send('POST', '/distributions', await createInput(domainName, true));

          // Assert
          expect(answer).toMatchObject({ status, body: { error: { code } } });
          expect(answer.body.error.message).not.toContain('is still there');
          expect(await leftovers(bucket)).toEqual({ distributions: [], accessControls: [] });
        }
      } finally {
        await s3().send(new DeleteBucketCommand({ Bucket: fullBucket }));
      }
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should serve a private bucket, cache it and ask it again after an invalidation',
    async () => {
      // Arrange
      const id = await createDistribution(true);
      const { domainName, name, settings } = await waitUntilDeployed(id);
      expect(name).toBe(`${PREFIX}-shop`);
      await waitForAnswer(domainName, '/index.html', 200);

      // Act and assert: the second answer comes from the cache
      expect(await ask(domainName, '/index.html')).toMatchObject({ body: 'home' });
      expect((await ask(domainName, '/index.html')).cache).toBe('Hit from cloudfront');
      expect((await ask(domainName, '/')).status).toBe(403);

      const { invalidation } = await expectOk('POST', `/distributions/${id}/invalidations`, {
        paths: ['/index.html'],
      });
      await waitFor('the invalidation to complete', async () => {
        const path = `/distributions/${id}/invalidations/${invalidation.id}`;
        const answer = await expectOk('GET', path);
        return answer.invalidation.status === 'Completed' ? true : undefined;
      });
      expect((await ask(domainName, '/index.html')).cache).toBe('Miss from cloudfront');

      await expectOk('PUT', `/distributions/${id}/settings`, {
        ...settings,
        defaultRootObject: 'index.html',
        loaded: settings,
      });
      await waitUntilDeployed(id);
      expect(await waitForAnswer(domainName, '/', 200)).toMatchObject({ body: 'home' });
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should grant the bucket, route by path, answer with an error page, then disable and delete',
    async () => {
      // Arrange
      const id = await createDistribution(false);
      const path = `/distributions/${id}`;
      const { domainName, behaviors } = await waitUntilDeployed(id);
      expect((await ask(domainName, '/images/logo.txt')).status).toBe(403);

      // Act: an access control of its own, the bucket policy, an origin with a path, a behavior
      const { originAccessControl } = await expectOk('POST', '/origin-access-controls', {
        name: uniqueName(PREFIX),
        description: '',
        originType: 's3',
        signingBehavior: 'always',
        signingProtocol: 'sigv4',
      });
      accessControlIds.push(originAccessControl.id);
      const signed = { ...origin, originAccessControlId: originAccessControl.id };
      await expectOk('PUT', `${path}/origins`, { ...signed, loaded: origin });
      await expectOk('POST', `${path}/origins`, { ...signed, id: 'old', path: '/old' });
      await expectOk('POST', `${path}/behaviors`, {
        ...behaviors[0],
        pathPattern: '/page.txt',
        targetOriginId: 'old',
      });
      await expectOk('POST', `${path}/error-responses`, {
        errorCode: 403,
        minTtl: 0,
        pagePath: '/images/logo.txt',
        responseCode: '200',
      });
      const accessPath = `${path}/origins/bucket/bucket-access`;
      expect((await expectOk('GET', accessPath)).bucketAccess.access).toBe('missing');
      await expectOk('POST', accessPath);
      expect((await expectOk('GET', accessPath)).bucketAccess.access).toBe('granted');
      await waitUntilDeployed(id);

      // Assert
      expect(await waitForAnswer(domainName, '/page.txt', 200)).toMatchObject({ body: 'old page' });
      expect(await waitForAnswer(domainName, '/missing.txt', 200)).toMatchObject({ body: 'logo' });
      const detail = await expectOk('GET', `/origin-access-controls/${originAccessControl.id}`);
      expect(detail.originAccessControl.usedBy).toHaveLength(2);
      expect(
        (await send('DELETE', `/origin-access-controls/${originAccessControl.id}`)).status,
      ).toBe(409);

      expect((await send('DELETE', path)).status).toBe(409);
      await expectOk('PUT', `${path}/state`, { isEnabled: false });
      await waitForAnswer(domainName, '/page.txt', 403);
      await expectOk('DELETE', path);
      expect((await send('GET', path)).status).toBe(404);
    },
    TEST_TIMEOUT_MS,
  );
});
