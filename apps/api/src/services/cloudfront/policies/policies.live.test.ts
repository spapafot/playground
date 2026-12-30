import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  ask,
  expectOk,
  LIVE_PREFIX,
  LIVE_TIMEOUT_MS,
  LiveSite,
  send,
  waitForAnswer,
  waitUntilDeployed,
} from '../live-site.js';
import type { CachePolicySettings } from './cache-policy.js';
import type { ResponseHeadersPolicySettings } from './response-headers-policy.js';

const NONE = { behavior: 'none', names: [] };
const site = new LiveSite({ 'page.txt': 'page' });
const policyPaths: string[] = [];

const cachePolicy: CachePolicySettings = {
  name: uniqueName(LIVE_PREFIX),
  description: 'Pages by their number',
  minTtl: 1,
  defaultTtl: 60,
  maxTtl: 600,
  headers: NONE,
  queryStrings: { behavior: 'whitelist', names: ['page'] },
  cookies: NONE,
  supportsGzip: true,
  supportsBrotli: false,
};

const headersPolicy: ResponseHeadersPolicySettings = {
  name: uniqueName(LIVE_PREFIX),
  description: '',
  cors: {
    allowedOrigins: ['https://www.example.com'],
    allowedHeaders: ['*'],
    allowedMethods: ['GET'],
    exposedHeaders: [],
    maxAge: 600,
    allowsCredentials: false,
    overridesOrigin: true,
  },
  strictTransportSecurity: null,
  contentTypeOptions: { overridesOrigin: true },
  frameOptions: { option: 'DENY', overridesOrigin: true },
  xssProtection: null,
  referrerPolicy: null,
  contentSecurityPolicy: null,
  customHeaders: [{ name: 'X-Shop', value: 'open', overridesOrigin: false }],
  removedHeaders: ['ETag'],
  serverTiming: { isEnabled: false, samplingRate: null },
};

async function createPolicy(collection: string, key: string, settings: object): Promise<string> {
  const { id } = (await expectOk('POST', collection, settings))[key];
  policyPaths.push(`${collection}/${id}`);
  return id;
}

beforeAll(() => site.setUp(), LIVE_TIMEOUT_MS);
afterAll(async () => {
  await site.tearDown();
  for (const path of policyPaths) await send('DELETE', path);
}, LIVE_TIMEOUT_MS);

describeLive('CloudFront policies (live)', () => {
  it(
    'should use own policies for a distribution, follow an edit and refuse to delete them',
    async () => {
      // Arrange
      const cacheId = await createPolicy('/cache-policies', 'cachePolicy', cachePolicy);
      const headersId = await createPolicy(
        '/response-headers-policies',
        'responseHeadersPolicy',
        headersPolicy,
      );
      const id = await site.createDistribution(true, {
        cachePolicyId: cacheId,
        responseHeadersPolicyId: headersId,
      });
      const { domainName } = await waitUntilDeployed(id);
      await waitForAnswer(domainName, '/page.txt', 200);

      // Assert: only the query string of the policy makes a new entry in the cache
      expect((await ask(domainName, '/page.txt?page=2')).cache).toBe('Miss from cloudfront');
      expect((await ask(domainName, '/page.txt?page=2&other=1')).cache).toBe('Hit from cloudfront');
      const answer = await ask(domainName, '/page.txt', { Origin: 'https://www.example.com' });
      expect(answer.headers).toMatchObject({
        'access-control-allow-origin': 'https://www.example.com',
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'DENY',
        'x-shop': 'open',
      });
      expect(answer.headers).not.toHaveProperty('etag');

      // Act and assert: an edit works at once and keeps everything else
      const path = `/response-headers-policies/${headersId}`;
      const { settings } = (await expectOk('GET', path)).responseHeadersPolicy;
      expect(settings).toEqual(headersPolicy);
      await expectOk('PUT', path, { ...settings, frameOptions: null, loaded: settings });
      const edited = (await expectOk('GET', path)).responseHeadersPolicy;
      expect(edited.settings).toEqual({ ...headersPolicy, frameOptions: null });
      expect(edited.usedBy).toMatchObject([{ distributionId: id, pathPatterns: [null] }]);
      expect((await ask(domainName, '/page.txt')).headers).not.toHaveProperty('x-frame-options');

      const { cachePolicies } = await expectOk('GET', '/cache-policies');
      expect(cachePolicies).toContainEqual(
        expect.objectContaining({ id: cacheId, isManaged: false, distributionCount: 1 }),
      );
      expect((await send('DELETE', `/cache-policies/${cacheId}`)).status).toBe(409);
      expect((await send('DELETE', path)).status).toBe(409);
      await site.deleteDistributions();
      await expectOk('DELETE', path);
      expect((await send('GET', path)).status).toBe(404);
    },
    LIVE_TIMEOUT_MS,
  );

  it('should keep an origin request policy with headers of CloudFront through an edit', async () => {
    // Arrange
    const settings = {
      name: uniqueName(LIVE_PREFIX),
      description: '',
      headers: {
        behavior: 'allViewerAndWhitelistCloudFront',
        names: ['CloudFront-Viewer-Country'],
      },
      queryStrings: { behavior: 'allExcept', names: ['token'] },
      cookies: { behavior: 'all', names: [] },
    };
    const id = await createPolicy('/origin-request-policies', 'originRequestPolicy', settings);
    const path = `/origin-request-policies/${id}`;

    // Act
    const edited = { ...settings, description: 'With the country' };
    await expectOk('PUT', path, { ...edited, loaded: settings });

    // Assert
    expect((await expectOk('GET', path)).originRequestPolicy.settings).toEqual(edited);
    const again = await send('POST', '/origin-request-policies', edited);
    expect(again).toMatchObject({
      status: 409,
      body: { error: { code: 'OriginRequestPolicyAlreadyExists' } },
    });
    const managed = (await expectOk('GET', '/origin-request-policies')).originRequestPolicies.find(
      (policy: { isManaged: boolean }) => policy.isManaged,
    );
    expect((await send('DELETE', `/origin-request-policies/${managed.id}`)).status).toBe(400);
  });
});
