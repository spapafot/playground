import {
  CreateBucketCommand,
  DeleteBucketCommand,
  PutBucketPolicyCommand,
} from '@aws-sdk/client-s3';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../test/live-emulator.js';
import {
  ask,
  bucketOrigin,
  createInput,
  expectOk,
  LIVE_PREFIX,
  LIVE_TIMEOUT_MS,
  liveClients,
  LiveSite,
  send,
  waitFor,
  waitForAnswer,
  waitUntilDeployed,
} from './live-site.js';

const ALMOST_FULL_POLICY_LENGTH = 20_300;

const site = new LiveSite({
  'index.html': 'home',
  'images/logo.txt': 'logo',
  'old/page.txt': 'old page',
});

beforeAll(() => site.setUp(), LIVE_TIMEOUT_MS);
afterAll(() => site.tearDown(), LIVE_TIMEOUT_MS);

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
      const missingBucket = uniqueName(`${LIVE_PREFIX}-none`);
      const fullBucket = uniqueName(`${LIVE_PREFIX}-full`);
      await liveClients.s3().send(new CreateBucketCommand({ Bucket: fullBucket }));
      try {
        await liveClients
          .s3()
          .send(new PutBucketPolicyCommand({ Bucket: fullBucket, Policy: fullPolicy(fullBucket) }));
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
        await liveClients.s3().send(new DeleteBucketCommand({ Bucket: fullBucket }));
      }
    },
    LIVE_TIMEOUT_MS,
  );

  it(
    'should serve a private bucket, cache it and ask it again after an invalidation',
    async () => {
      // Arrange
      const id = await site.createDistribution(true);
      const { domainName, name, settings } = await waitUntilDeployed(id);
      expect(name).toBe(`${LIVE_PREFIX}-shop`);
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
    LIVE_TIMEOUT_MS,
  );

  it(
    'should grant the bucket, route by path, answer with an error page, then disable and delete',
    async () => {
      // Arrange
      const id = await site.createDistribution(false);
      const path = `/distributions/${id}`;
      const { domainName, behaviors } = await waitUntilDeployed(id);
      expect((await ask(domainName, '/images/logo.txt')).status).toBe(403);

      // Act: an access control of its own, the bucket policy, an origin with a path, a behavior
      const { originAccessControl } = await expectOk('POST', '/origin-access-controls', {
        name: uniqueName(LIVE_PREFIX),
        description: '',
        originType: 's3',
        signingBehavior: 'always',
        signingProtocol: 'sigv4',
      });
      site.accessControlIds.push(originAccessControl.id);
      const origin = { ...bucketOrigin, domainName: site.domainName };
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
    LIVE_TIMEOUT_MS,
  );
});
