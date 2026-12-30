import { AmplifyClient, ListAppsCommand } from '@aws-sdk/client-amplify';
import {
  CloudFrontClient,
  type DistributionConfig,
  GetDistributionConfigCommand,
  ListDistributionsByWebACLIdCommand,
  ListDistributionsCommand,
  ListTagsForResourceCommand,
  UpdateDistributionCommand,
} from '@aws-sdk/client-cloudfront';
import {
  AssociateWebACLCommand,
  CreateWebACLCommand,
  DeleteWebACLCommand,
  DisassociateWebACLCommand,
  GetWebACLCommand,
  GetWebACLForResourceCommand,
  ListResourcesForWebACLCommand,
  ListTagsForResourceCommand as ListWafTagsCommand,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestRoutes, wafError } from '../test-routes.js';

const wafMock = mockClient(WAFV2Client);
const cloudFrontMock = mockClient(CloudFrontClient);
const amplifyMock = mockClient(AmplifyClient);
const send = createTestRoutes();

const ACL_ARN = 'arn:aws:wafv2:us-east-1:000000000000:global/webacl';
const SHOP = { Id: '1', Name: 'shop', ARN: `${ACL_ARN}/shop/1` };
const OTHER = `${ACL_ARN}/other/9`;
const SITE = 'arn:aws:cloudfront::000000000000:distribution/E1SITE';
const DOCS = 'arn:aws:cloudfront::000000000000:distribution/E2DOCS';
const APP = 'arn:aws:amplify:us-east-1:000000000000:apps/d1';
const PATH = '/web-acls/global/shop/1/resources';

/** What each distribution stores. The members beside the web ACL must stay. */
let configs: Record<string, DistributionConfig>;

const summary = (arn: string) => {
  const id = arn.split('/')[1] ?? '';
  return { Id: id, ARN: arn, WebACLId: configs[id]?.WebACLId };
};
const listOf = (...arns: string[]) => ({
  DistributionList: { Items: arns.map(summary), IsTruncated: false } as never,
});

beforeEach(() => {
  for (const mock of [wafMock, cloudFrontMock, amplifyMock]) mock.reset();
  configs = {
    E1SITE: { CallerReference: 'site', Comment: 'Site', WebACLId: '' } as DistributionConfig,
    E2DOCS: { CallerReference: 'docs', Comment: 'Docs', WebACLId: OTHER } as DistributionConfig,
  };
  cloudFrontMock.on(ListDistributionsCommand).resolves(listOf(SITE, DOCS));
  cloudFrontMock
    .on(ListTagsForResourceCommand)
    .resolves({ Tags: { Items: [] } })
    .on(ListTagsForResourceCommand, { Resource: SITE })
    .resolves({ Tags: { Items: [{ Key: 'Name', Value: 'site' }] } });
  cloudFrontMock.on(GetDistributionConfigCommand).callsFake(({ Id: id }: { Id: string }) => ({
    DistributionConfig: configs[id],
    ETag: `tag-${id}`,
  }));
  cloudFrontMock.on(UpdateDistributionCommand).callsFake((input) => {
    configs[input.Id] = input.DistributionConfig;
    return {};
  });
  amplifyMock.on(ListAppsCommand).resolves({ apps: [{ appArn: APP, name: 'app' }] as never });
  wafMock.on(GetWebACLCommand).resolves({ WebACL: SHOP as never, LockToken: 'token' });
  wafMock.on(ListWafTagsCommand).resolves({});
  wafMock.on(GetWebACLForResourceCommand).resolves({});
  wafMock.on(ListResourcesForWebACLCommand).resolves({});
  wafMock.on(AssociateWebACLCommand).resolves({});
});

describe('distributions as resources of a web ACL', () => {
  it('should be offered with their name and the web ACL that they have', async () => {
    const { body } = await send('GET', '/resources?scope=CLOUDFRONT');

    expect(body.resources).toEqual([
      { arn: SITE, name: 'site (E1SITE)', type: 'CLOUDFRONT', webAcl: null },
      {
        arn: DOCS,
        name: 'E2DOCS',
        type: 'CLOUDFRONT',
        webAcl: { arn: OTHER, name: 'other' },
      },
      { arn: APP, name: 'app', type: 'AMPLIFY', webAcl: null },
    ]);
  });

  it('should be offered without one that is deleted while the list is read', async () => {
    const missing = Object.assign(new Error('Gone'), {
      name: 'NoSuchDistribution',
      $metadata: { httpStatusCode: 404 },
    });
    cloudFrontMock.on(GetDistributionConfigCommand, { Id: 'E1SITE' }).rejects(missing);
    cloudFrontMock.on(ListTagsForResourceCommand, { Resource: DOCS }).rejects(missing);

    const { status, body } = await send('GET', '/resources?scope=CLOUDFRONT');

    expect(status).toBe(200);
    expect(body.resources.map(({ arn }: { arn: string }) => arn)).toEqual([SITE, APP]);
    expect(cloudFrontMock.commandCalls(GetDistributionConfigCommand)).toHaveLength(0);
  });

  it('should be listed for their web ACL, from every page', async () => {
    cloudFrontMock
      .on(ListDistributionsByWebACLIdCommand, { WebACLId: SHOP.ARN, Marker: undefined })
      .resolves({
        DistributionList: {
          Items: [summary(SITE)],
          IsTruncated: true,
          NextMarker: 'next',
        } as never,
      })
      .on(ListDistributionsByWebACLIdCommand, { WebACLId: SHOP.ARN, Marker: 'next' })
      .resolves(listOf(DOCS));

    const { body } = await send('GET', PATH);

    expect(body.resources).toEqual([
      { arn: SITE, type: 'CLOUDFRONT', name: 'site (E1SITE)' },
      { arn: DOCS, type: 'CLOUDFRONT', name: 'E2DOCS' },
    ]);
  });

  it('should get the web ACL through CloudFront, with everything else as it was', async () => {
    const { status } = await send('POST', PATH, {
      resources: [
        { arn: SITE, webAclArn: null },
        { arn: DOCS, webAclArn: OTHER },
        { arn: APP, webAclArn: null },
      ],
    });

    expect(status).toBe(204);
    expect(configs).toEqual({
      E1SITE: { CallerReference: 'site', Comment: 'Site', WebACLId: SHOP.ARN },
      E2DOCS: { CallerReference: 'docs', Comment: 'Docs', WebACLId: SHOP.ARN },
    });
    expect(wafMock.commandCalls(AssociateWebACLCommand).map((call) => call.args[0].input)).toEqual([
      { ResourceArn: APP, WebACLArn: SHOP.ARN },
    ]);
  });

  it('should get their old web ACL back when a later resource fails', async () => {
    wafMock.on(AssociateWebACLCommand).rejects(wafError('WAFUnavailableEntityException'));

    const { status } = await send('POST', PATH, {
      resources: [
        { arn: DOCS, webAclArn: OTHER },
        { arn: SITE, webAclArn: null },
        { arn: APP, webAclArn: null },
      ],
    });

    expect(status).toBe(404);
    expect(configs['E2DOCS']?.WebACLId).toBe(OTHER);
    expect(configs['E1SITE']?.WebACLId).toBe('');
  });

  it('should lose the web ACL without a call that WAF refuses', async () => {
    configs['E1SITE']!.WebACLId = SHOP.ARN;

    const { status } = await send('DELETE', `${PATH}?arn=${encodeURIComponent(SITE)}`);

    expect(status).toBe(204);
    expect(configs['E1SITE']).toEqual({ CallerReference: 'site', Comment: 'Site', WebACLId: '' });
    expect(wafMock.commandCalls(DisassociateWebACLCommand)).toHaveLength(0);
  });

  it('should be said to have no web ACL when they lost the one of the page', async () => {
    const { status, body } = await send('POST', PATH, {
      resources: [{ arn: SITE, webAclArn: OTHER }],
    });

    expect(status).toBe(409);
    expect(body.error.message).toBe(
      `${SITE} has no web ACL now, which changed since you opened this page. Nothing was saved.`,
    );
  });

  it('should keep a web ACL that CloudFront gave them meanwhile', async () => {
    const refusals = [
      await send('DELETE', `${PATH}?arn=${encodeURIComponent(DOCS)}`),
      await send('POST', PATH, { resources: [{ arn: DOCS, webAclArn: null }] }),
    ];

    expect(refusals.map(({ status }) => status)).toEqual([409, 409]);
    expect(cloudFrontMock.commandCalls(UpdateDistributionCommand)).toHaveLength(0);
  });

  it('should be protected by a new web ACL from the start', async () => {
    wafMock.on(CreateWebACLCommand).resolves({ Summary: { ...SHOP, LockToken: 'new' } });

    const { status } = await send('POST', '/web-acls', {
      name: 'shop',
      scope: 'CLOUDFRONT',
      description: null,
      defaultAction: { Allow: {} },
      cloudWatchMetrics: true,
      sampledRequests: true,
      metricName: 'shop',
      rules: [],
      resources: [{ arn: SITE, webAclArn: null }],
    });

    expect(status).toBe(201);
    expect(configs['E1SITE']?.WebACLId).toBe(SHOP.ARN);
    expect(wafMock.commandCalls(DeleteWebACLCommand)).toHaveLength(0);
  });
});
