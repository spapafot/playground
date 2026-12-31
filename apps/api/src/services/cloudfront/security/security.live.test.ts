import { GetDistributionConfigCommand, CloudFrontClient } from '@aws-sdk/client-cloudfront';
import { DeleteWebACLCommand, GetWebACLCommand, WAFV2Client } from '@aws-sdk/client-wafv2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import {
  ask,
  createInput,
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
import type { ProtectionsDto } from './protections-service.js';

const getWaf = liveClients.provider('live-cloudfront-waf', (base) => new WAFV2Client(base));
const getCloudFront = liveClients.provider(
  'live-cloudfront-security',
  (base) => new CloudFrontClient(base),
);
const site = new LiveSite({ 'index.html': 'home' });
const app = liveApp();
/** Made here or by the console, as [name, ID]. */
const webAcls: [string, string][] = [];

async function sendWaf(method: string, path: string, body?: unknown) {
  const response = await app.request(`/api/waf${path}`, {
    method,
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : undefined };
}

/** Blocks requests with "x-shop: bad", and protects the resources from the start. */
async function createWebAcl(resources: { arn: string; webAclArn: string | null }[]) {
  const name = uniqueName(LIVE_PREFIX);
  const { status, body } = await sendWaf('POST', '/web-acls', {
    name,
    scope: 'CLOUDFRONT',
    description: null,
    defaultAction: { Allow: {} },
    cloudWatchMetrics: true,
    sampledRequests: true,
    metricName: name,
    rules: [
      {
        Name: 'bad-header',
        Statement: {
          ByteMatchStatement: {
            SearchString: 'bad',
            FieldToMatch: { SingleHeader: { Name: 'x-shop' } },
            TextTransformations: [{ Priority: 0, Type: 'NONE' }],
            PositionalConstraint: 'EXACTLY',
          },
        },
        Action: { Block: {} },
        VisibilityConfig: {
          SampledRequestsEnabled: true,
          CloudWatchMetricsEnabled: true,
          MetricName: 'bad-header',
        },
      },
    ],
    resources,
  });
  expect(status, JSON.stringify(body)).toBe(201);
  webAcls.push([name, body.webAcl.id]);
  return {
    name,
    arn: body.webAcl.arn as string,
    path: `/web-acls/global/${name}/${body.webAcl.id}`,
  };
}

function trackWebAcl(arn: string): void {
  const [, , name = '', id = ''] = arn.split('/');
  webAcls.push([name, id]);
}

const readProtections = async (id: string): Promise<ProtectionsDto> =>
  (await expectOk('GET', `/distributions/${id}/protections`)).protections;

const readConfig = async (id: string) =>
  (await getCloudFront().send(new GetDistributionConfigCommand({ Id: id }))).DistributionConfig;

/** The edge takes a moment longer than the page says. */
async function waitForStatus(id: string, headers: Record<string, string>, status: number) {
  const { domainName } = await waitUntilDeployed(id);
  await waitFor(`${JSON.stringify(headers)} to answer ${status}`, async () => {
    const answer = await ask(domainName, '/index.html', headers);
    return answer.status === status ? answer : undefined;
  });
}

const BAD = { 'x-shop': 'bad' };
const BROWSER = { 'user-agent': 'Mozilla/5.0' };

describeLive('the security of a distribution', () => {
  beforeAll(() => site.setUp(), LIVE_TIMEOUT_MS);
  afterAll(async () => {
    await site.tearDown();
    for (const [Name, Id] of webAcls) {
      const key = { Name, Id, Scope: 'CLOUDFRONT' } as const;
      const { LockToken } = await getWaf().send(new GetWebACLCommand(key));
      await getWaf().send(new DeleteWebACLCommand({ ...key, LockToken }));
    }
  }, LIVE_TIMEOUT_MS);

  it(
    'should block a request by the web ACL that WAF or CloudFront sets, and see each other',
    async () => {
      const id = await site.createDistribution();
      const { arn } = await getDistribution(id);
      const before = await readConfig(id);

      // From WAF
      const first = await createWebAcl([{ arn, webAclArn: null }]);
      await waitForStatus(id, BAD, 403);
      await waitForStatus(id, {}, 200);
      expect((await readProtections(id)).webAcl).toEqual({ arn: first.arn, name: first.name });
      expect(await readConfig(id)).toEqual({ ...before, WebACLId: first.arn });

      // From the distribution
      const second = await createWebAcl([]);
      await expectOk('PUT', `/distributions/${id}/web-acl`, {
        choice: { kind: 'existing', arn: second.arn },
        loaded: first.arn,
      });
      const [ofFirst, ofSecond] = await Promise.all(
        [first, second].map(async ({ path }) => (await sendWaf('GET', `${path}/resources`)).body),
      );
      expect(ofFirst.resources).toEqual([]);
      expect(ofSecond.resources).toEqual([
        { arn, name: `${LIVE_PREFIX}-shop (${id})`, type: 'CLOUDFRONT' },
      ]);

      // An old page of WAF doesn't take the new web ACL off
      const query = `?arn=${encodeURIComponent(arn)}`;
      expect((await sendWaf('DELETE', `${first.path}/resources${query}`)).status).toBe(409);
      expect((await sendWaf('DELETE', second.path)).status).toBe(409);
      expect((await sendWaf('DELETE', `${second.path}/resources${query}`)).status).toBe(204);
      await waitForStatus(id, BAD, 200);
      expect(await readConfig(id)).toEqual(before);
    },
    LIVE_TIMEOUT_MS,
  );

  it(
    'should answer at its local address behind the recommended web ACL',
    async () => {
      const input = await createInput(site.domainName, true);
      const { distribution } = await expectOk('POST', '/distributions', {
        ...input,
        webAcl: { kind: 'recommended', isMonitoring: false },
      });
      await site.track(distribution.id);
      const { webAcl, states, ruleCount } = await readProtections(distribution.id);
      trackWebAcl(webAcl?.arn ?? '');

      expect(webAcl?.name).toMatch(/^CreatedByCloudFront-/);
      expect(states).toEqual({ core: 'on', ddos: 'off', rateLimiting: 'off', sql: 'off' });
      expect(ruleCount).toBe(3);
      await waitForStatus(distribution.id, BROWSER, 200);
      // The common rule set blocks a request without a user agent
      await waitForStatus(distribution.id, {}, 403);
    },
    LIVE_TIMEOUT_MS,
  );

  it(
    'should answer only viewers of the countries that may ask',
    async () => {
      const id = await site.createDistribution();
      const { geoRestriction } = await getDistribution(id);
      const greek = { 'cloudfront-viewer-country': 'GR' };
      const restrict = (type: string, countries: string[], loaded: unknown) =>
        expectOk('PUT', `/distributions/${id}/geo-restriction`, { type, countries, loaded });

      expect(geoRestriction).toEqual({ type: 'none', countries: [] });
      await restrict('whitelist', ['GR', 'CY'], geoRestriction);
      await waitForStatus(id, {}, 403);
      await waitForStatus(id, greek, 200);

      const { geoRestriction: allowed } = await getDistribution(id);
      expect(allowed).toEqual({ type: 'whitelist', countries: ['GR', 'CY'] });
      await restrict('blacklist', ['GR'], allowed);
      await waitForStatus(id, {}, 200);
      await waitForStatus(id, greek, 403);

      await restrict('none', [], { type: 'blacklist', countries: ['GR'] });
      await waitForStatus(id, greek, 200);
    },
    LIVE_TIMEOUT_MS,
  );

  it(
    'should leave no web ACL behind when the distribution is refused',
    async () => {
      const input = await createInput(site.domainName, false);
      const names = async () =>
        (await sendWaf('GET', '/web-acls/options?scope=CLOUDFRONT')).body.webAcls
          .map(({ name }: { name: string }) => name)
          .filter((name: string) => name.startsWith('CreatedByCloudFront-'));
      const before = await names();

      const { status } = await send('POST', '/distributions', {
        ...input,
        behavior: { ...input.behavior, cachePolicyId: '00000000-0000-0000-0000-000000000000' },
        webAcl: { kind: 'recommended', isMonitoring: true },
      });

      expect(status).toBeGreaterThanOrEqual(400);
      expect(await names()).toEqual(before);
    },
    LIVE_TIMEOUT_MS,
  );
});
