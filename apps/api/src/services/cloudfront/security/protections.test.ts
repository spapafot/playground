import {
  CloudFrontClient,
  CreateDistributionWithTagsCommand,
  type DistributionConfig,
  UpdateDistributionCommand,
} from '@aws-sdk/client-cloudfront';
import {
  CreateWebACLCommand,
  DeleteWebACLCommand,
  GetWebACLCommand,
  ListWebACLsCommand,
  type Rule,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { toBehavior } from '../behaviors/behavior-settings.js';
import { toOrigin } from '../origins/origin-settings.js';
import {
  cloudFrontError,
  createTestRoutes,
  DISTRIBUTION_ARN,
  DISTRIBUTION_ID,
  fullConfig,
  mockDistribution,
  savedConfigs,
  staleETagError,
  without,
} from '../test-distribution.js';

const cloudFront = mockClient(CloudFrontClient);
const waf = mockClient(WAFV2Client);
const send = createTestRoutes();
const PATH = `/distributions/${DISTRIBUTION_ID}`;
const ACL_ARN = 'arn:aws:wafv2:us-east-1:000000000000:global/webacl';
const SHOP = `${ACL_ARN}/shop/1`;
const OTHER = `${ACL_ARN}/other/2`;
const NEW = `${ACL_ARN}/new/3`;
const RECOMMENDED = { kind: 'recommended', isMonitoring: false };

beforeEach(() => {
  cloudFront.reset();
  waf.reset();
  waf
    .on(CreateWebACLCommand)
    .resolves({ Summary: { ARN: NEW, Name: 'new', Id: '3', LockToken: 'lock' } })
    .on(DeleteWebACLCommand)
    .resolves({});
});

/** The distribution has the web ACL "shop" unless a test says otherwise. */
function mockWebAcl(changes: Partial<DistributionConfig> = {}): void {
  mockDistribution(cloudFront, { ...fullConfig(), ...changes });
}

const save = (choice: unknown, loaded: string | null) =>
  send('PUT', `${PATH}/web-acl`, { choice, loaded });

describe('the web ACL of a distribution', () => {
  it('should change nothing but the web ACL', async () => {
    mockWebAcl();

    const { status } = await save({ kind: 'existing', arn: OTHER }, SHOP);

    expect(status).toBe(204);
    expect(savedConfigs(cloudFront)).toEqual([{ ...fullConfig(), WebACLId: OTHER }]);
    expect(waf.calls()).toHaveLength(0);
  });

  it('should take the web ACL off and leave it in WAF', async () => {
    mockWebAcl();

    const { status } = await save({ kind: 'none' }, SHOP);

    expect(status).toBe(204);
    expect(savedConfigs(cloudFront)[0]?.WebACLId).toBe('');
    expect(waf.commandCalls(DeleteWebACLCommand)).toHaveLength(0);
  });

  it('should refuse a save when WAF gave the distribution another web ACL meanwhile', async () => {
    mockWebAcl({ WebACLId: OTHER });

    const { status, body } = await save({ kind: 'none' }, SHOP);

    expect(status).toBe(409);
    expect(body.error.code).toBe('ChangedSinceOpened');
    expect(savedConfigs(cloudFront)).toEqual([]);
  });

  it('should save again on a newer state when somebody saved in between', async () => {
    mockWebAcl({ WebACLId: '' });
    cloudFront.on(UpdateDistributionCommand).rejectsOnce(staleETagError()).resolves({});

    const { status } = await save({ kind: 'existing', arn: SHOP }, null);

    expect(status).toBe(204);
    expect(savedConfigs(cloudFront)).toHaveLength(2);
  });

  it('should create the recommended web ACL, whose rule about local addresses only counts', async () => {
    mockWebAcl({ WebACLId: '' });

    const { status } = await save(RECOMMENDED, null);

    expect(status).toBe(204);
    const created = waf.commandCalls(CreateWebACLCommand)[0]?.args[0].input;
    expect(created?.Name).toMatch(/^CreatedByCloudFront-[0-9a-f]{8}$/);
    expect(created).toMatchObject({ Scope: 'CLOUDFRONT', DefaultAction: { Allow: {} } });
    expect(created?.Rules?.map((rule) => [rule.Priority, rule.Name, rule.OverrideAction])).toEqual([
      [0, 'AWS-AWSManagedRulesAmazonIpReputationList', { None: {} }],
      [1, 'AWS-AWSManagedRulesCommonRuleSet', { None: {} }],
      [2, 'AWS-AWSManagedRulesKnownBadInputsRuleSet', { None: {} }],
    ]);
    expect(created?.Rules?.[2]?.Statement?.ManagedRuleGroupStatement?.RuleActionOverrides).toEqual([
      { Name: 'Host_localhost_HEADER', ActionToUse: { Count: {} } },
    ]);
    expect(savedConfigs(cloudFront)[0]?.WebACLId).toBe(NEW);
  });

  it('should only count in monitor mode', async () => {
    mockWebAcl({ WebACLId: '' });

    await save({ kind: 'recommended', isMonitoring: true }, null);

    const rules = waf.commandCalls(CreateWebACLCommand)[0]?.args[0].input.Rules ?? [];
    expect(rules).toHaveLength(3);
    expect(rules.every((rule) => rule.OverrideAction?.Count)).toBe(true);
  });

  it('should delete the new web ACL again when the distribution does not take it', async () => {
    mockWebAcl({ WebACLId: '' });
    cloudFront
      .on(UpdateDistributionCommand)
      .rejects(cloudFrontError('InvalidWebACLId', 400, 'Not accessible'));

    const { status, body } = await save(RECOMMENDED, null);

    expect(status).toBe(400);
    expect(body.error.message).toBe('Not accessible');
    expect(waf.commandCalls(DeleteWebACLCommand)[0]?.args[0].input).toEqual({
      Name: 'new',
      Id: '3',
      Scope: 'CLOUDFRONT',
      LockToken: 'lock',
    });
  });

  it('should name the new web ACL when it can not be deleted again', async () => {
    mockWebAcl({ WebACLId: OTHER });
    waf.on(DeleteWebACLCommand).rejects(cloudFrontError('WAFInternalErrorException', 500));

    const { body } = await save(RECOMMENDED, null);

    expect(body.error.message).toMatch(
      /The web ACL CreatedByCloudFront-\w+ was created and is still there\. Delete it by hand\.$/,
    );
  });
});

describe('the web ACLs to choose from', () => {
  it('should be those of the CloudFront scope', async () => {
    waf.on(ListWebACLsCommand, { Scope: 'CLOUDFRONT' }).resolves({
      WebACLs: [{ ARN: SHOP, Name: 'shop', Id: '1', Description: '' }],
      NextMarker: 'shop',
    });

    const { body } = await send('GET', '/web-acls');

    expect(body.webAcls).toEqual([{ arn: SHOP, name: 'shop', description: null }]);
  });
});

describe('the protections of a distribution', () => {
  const managed = (Name: string, OverrideAction: Rule['OverrideAction'] = { None: {} }) => ({
    Name,
    OverrideAction,
    Statement: { ManagedRuleGroupStatement: { VendorName: 'AWS', Name } },
  });
  const sqlMatch = { SqliMatchStatement: { FieldToMatch: { Body: {} }, TextTransformations: [] } };
  const own = (Statement: Rule['Statement'], Action: Rule['Action']) => ({
    Name: 'own',
    Action,
    Statement,
  });

  async function readProtections(rules: unknown[]) {
    mockWebAcl();
    waf
      .on(GetWebACLCommand, { Name: 'shop', Id: '1', Scope: 'CLOUDFRONT' })
      .resolves({ WebACL: { Rules: rules } as never });
    return (await send('GET', `${PATH}/protections`)).body.protections;
  }

  it('should say which protections block, only count, or are missing', async () => {
    const protections = await readProtections([
      managed('AWSManagedRulesCommonRuleSet', { Count: {} }),
      managed('AWSManagedRulesKnownBadInputsRuleSet'),
      managed('AWSManagedRulesSQLiRuleSet', { Count: {} }),
      own({ RateBasedStatement: { Limit: 100, AggregateKeyType: 'IP' } }, { Block: {} }),
    ]);

    expect(protections).toEqual({
      webAcl: { arn: SHOP, name: 'shop' },
      states: { core: 'on', ddos: 'off', rateLimiting: 'on', sql: 'counting' },
      ruleCount: 4,
    });
  });

  it.each([
    { action: { Block: {} }, state: 'on' },
    { action: { Count: {} }, state: 'counting' },
    { action: { Allow: {} }, state: 'off' },
  ])('should take an own rule against SQL with $action as $state', async ({ action, state }) => {
    const nested = { NotStatement: { Statement: { AndStatement: { Statements: [sqlMatch] } } } };

    const protections = await readProtections([own(nested as never, action)]);

    expect(protections.states.sql).toBe(state);
  });

  it('should answer without a web ACL', async () => {
    mockWebAcl({ WebACLId: '' });

    const { body } = await send('GET', `${PATH}/protections`);

    expect(body.protections).toEqual({ webAcl: null, states: null, ruleCount: 0 });
  });

  it.each([
    { stored: SHOP, name: 'shop' },
    { stored: '7a1b-classic', name: '7a1b-classic' },
  ])('should still name a web ACL that WAF does not have: $stored', async ({ stored, name }) => {
    mockWebAcl({ WebACLId: stored });
    waf.on(GetWebACLCommand).rejects(cloudFrontError('WAFNonexistentItemException', 400));

    const { body } = await send('GET', `${PATH}/protections`);

    expect(body.protections).toEqual({
      webAcl: { arn: stored, name },
      states: null,
      ruleCount: 0,
    });
  });
});

describe('a new distribution with a web ACL', () => {
  const config = fullConfig();
  const input = {
    name: 'shop',
    description: '',
    tags: {},
    origin: toOrigin(config.Origins!.Items![0]!),
    behavior: {
      ...toBehavior(config.CacheBehaviors!.Items![1]!),
      pathPattern: null,
      targetOriginId: 'bucket',
    },
    grantsOriginAccess: false,
  };

  it.each([
    { webAcl: { kind: 'none' }, stored: '' },
    { webAcl: { kind: 'existing', arn: SHOP }, stored: SHOP },
    { webAcl: RECOMMENDED, stored: NEW },
  ])('should store "$stored" for $webAcl.kind', async ({ webAcl, stored }) => {
    cloudFront
      .on(CreateDistributionWithTagsCommand)
      .resolves({ Distribution: { Id: DISTRIBUTION_ID, ARN: DISTRIBUTION_ARN } as never });

    const { status } = await send('POST', '/distributions', { ...input, webAcl });

    expect(status).toBe(201);
    const { DistributionConfigWithTags: created } = cloudFront.commandCalls(
      CreateDistributionWithTagsCommand,
    )[0]!.args[0].input;
    expect(created?.DistributionConfig?.WebACLId).toBe(stored);
  });

  it('should leave no web ACL behind when the distribution is refused', async () => {
    cloudFront
      .on(CreateDistributionWithTagsCommand)
      .rejects(cloudFrontError('InvalidOrigin', 400, 'No such origin'));

    const { status } = await send('POST', '/distributions', { ...input, webAcl: RECOMMENDED });

    expect(status).toBe(400);
    expect(waf.commandCalls(DeleteWebACLCommand)).toHaveLength(1);
  });

  it('should expect a choice', async () => {
    const { status } = await send('POST', '/distributions', without(input, 'name'));

    expect(status).toBe(400);
  });
});
