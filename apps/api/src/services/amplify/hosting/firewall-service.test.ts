import { AmplifyClient, GetAppCommand } from '@aws-sdk/client-amplify';
import {
  AssociateWebACLCommand,
  CreateIPSetCommand,
  CreateWebACLCommand,
  DeleteIPSetCommand,
  DeleteWebACLCommand,
  DisassociateWebACLCommand,
  GetIPSetCommand,
  GetRuleGroupCommand,
  GetWebACLCommand,
  ListIPSetsCommand,
  ListResourcesForWebACLCommand,
  ListRuleGroupsCommand,
  ListWebACLsCommand,
  UpdateIPSetCommand,
  UpdateWebACLCommand,
  WAFAssociatedItemException,
  WAFV2Client,
  type CountryCode,
  type IPSetSummary,
  type Rule,
  type WebACL,
  type WebACLSummary,
} from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestApp } from '../amplify-test-utils.js';
import { editFirewallRules, ruleFingerprint, type FirewallSettings } from './firewall-rules.js';
import type { FirewallDto, WebAclSummaryDto } from './firewall-service.js';
import { createHostingRoutes } from './routes.js';

const APP_ID = 'd1a2b3c4';
const APP_ARN = `arn:aws:amplify:us-east-1:000000000000:apps/${APP_ID}`;
const OTHER_APP_ARN = 'arn:aws:amplify:us-east-1:000000000000:apps/dother';
const WAF_ARN_PREFIX = 'arn:aws:wafv2:us-east-1:000000000000:global';
const OWN_ACL: WebACLSummary = {
  Name: `amplify-${APP_ID}`,
  Id: 'acl-1',
  ARN: `${WAF_ARN_PREFIX}/webacl/amplify-${APP_ID}/acl-1`,
};
const OTHER_ACL: WebACLSummary = {
  Name: 'shared',
  Id: 'acl-2',
  ARN: `${WAF_ARN_PREFIX}/webacl/shared/acl-2`,
};
const IPV4_SET: IPSetSummary = {
  Name: `amplify-${APP_ID}-ipv4`,
  Id: 'set-4',
  ARN: `${WAF_ARN_PREFIX}/ipset/amplify-${APP_ID}-ipv4/set-4`,
};
const IPV6_SET: IPSetSummary = {
  Name: `amplify-${APP_ID}-ipv6`,
  Id: 'set-6',
  ARN: `${WAF_ARN_PREFIX}/ipset/amplify-${APP_ID}-ipv6/set-6`,
};
const VISIBILITY = {
  SampledRequestsEnabled: true,
  CloudWatchMetricsEnabled: true,
  MetricName: 'metric',
};
/** A rule that somebody added in WAF. */
const RATE_RULE: Rule = {
  Name: 'rate',
  Priority: 7,
  Action: { Block: {} },
  Statement: { RateBasedStatement: { Limit: 500, AggregateKeyType: 'IP' } },
  VisibilityConfig: VISIBILITY,
};
/** Playground's rule for the countries, or what somebody made of it. */
function countryRule(
  action: 'Block' | 'Count' | 'Allow',
  countryCodes: CountryCode[] = ['DE'],
): Rule {
  return {
    Name: 'CountryProtection',
    Priority: 5,
    Action: { [action]: {} },
    Statement: { GeoMatchStatement: { CountryCodes: countryCodes } },
    VisibilityConfig: VISIBILITY,
  };
}

const amplifyMock = mockClient(AmplifyClient);
const wafMock = mockClient(WAFV2Client);

interface Body {
  firewall?: FirewallDto;
  keptIpSets?: string[];
  webAcls?: WebAclSummaryDto[];
  error?: { code: string; message: string };
}

const NEW_FIREWALL = {
  source: 'NEW',
  amplifyRecommended: true,
  restrictDefaultDomain: false,
  ipProtection: { action: 'BLOCK', addresses: ['192.0.2.0/24'] },
  countryProtection: null,
};

function call(path: string, method = 'GET', body?: unknown) {
  return callRoute<Body>(
    createTestApp(createHostingRoutes),
    `/apps/${APP_ID}${path}`,
    method,
    body,
  );
}

function givenApp(webAclArn?: string) {
  amplifyMock.on(GetAppCommand).resolves({
    app: {
      appId: APP_ID,
      appArn: APP_ARN,
      wafConfiguration: webAclArn ? { webAclArn, wafStatus: 'ASSOCIATION_SUCCESS' } : undefined,
    } as never,
  });
}

/** What GetWebACL answers for the web ACL that Playground made. */
function givenOwnWebAcl(rules: Rule[], settings: Partial<WebACL> = {}) {
  const webAcl = { ...OWN_ACL, DefaultAction: { Allow: {} }, ...settings, Rules: rules };
  wafMock
    .on(GetWebACLCommand)
    .resolves({ WebACL: webAcl as unknown as WebACL, LockToken: 'acl-lock' });
}

/** The WAF lists answer a marker on their last page, then an empty page. */
function givenWebAcls(webAcls: WebACLSummary[]) {
  wafMock
    .on(ListWebACLsCommand)
    .callsFake((input: { NextMarker?: string }) =>
      input.NextMarker ? { WebACLs: [] } : { WebACLs: webAcls, NextMarker: 'last' },
    );
}

function givenIpSets(ipSets: IPSetSummary[]) {
  wafMock
    .on(ListIPSetsCommand)
    .callsFake((input: { NextMarker?: string }) =>
      input.NextMarker ? { IPSets: [] } : { IPSets: ipSets, NextMarker: 'last' },
    );
}

/** WAF deletes no IP set that a rule of another web ACL uses. */
function givenIpSetInUse(ipSet: IPSetSummary) {
  wafMock
    .on(DeleteIPSetCommand, { Name: ipSet.Name })
    .rejects(new WAFAssociatedItemException({ message: 'It is in use.', $metadata: {} }));
}

function wafInputs(command: new (...args: never[]) => unknown) {
  return wafMock
    .commandCalls(command as never)
    .map((call) => (call.args[0] as { input: unknown }).input);
}

beforeEach(() => {
  amplifyMock.reset();
  wafMock.reset();
  givenOwnWebAcl([]);
  wafMock
    .on(GetIPSetCommand)
    .resolves({ IPSet: { Addresses: [] } as never, LockToken: 'set-lock' });
  wafMock.on(CreateIPSetCommand).resolves({ Summary: IPV4_SET });
  wafMock.on(CreateWebACLCommand).resolves({ Summary: OWN_ACL });
  wafMock.on(ListResourcesForWebACLCommand).resolves({ ResourceArns: [] });
  wafMock.on(ListRuleGroupsCommand).resolves({ RuleGroups: [] });
  givenIpSets([]);
  givenWebAcls([]);
});

describe('Amplify firewall routes', () => {
  describe('GET /apps/:appId/firewall', () => {
    it('should answer no web ACL when the app has no firewall', async () => {
      givenApp();

      const { status, body } = await call('/firewall');

      expect(status).toBe(200);
      expect(body?.firewall).toEqual({
        webAcl: null,
        wafStatus: null,
        statusReason: null,
        settings: {
          amplifyRecommended: false,
          restrictDefaultDomain: false,
          ipProtection: null,
          countryProtection: null,
        },
        rules: [],
        keptWebAcl: null,
      });
    });

    it.each([
      { usedBy: 'no web ACL', webAclArn: undefined },
      { usedBy: 'another web ACL', webAclArn: OTHER_ACL.ARN },
    ])('should answer its own web ACL that stayed for an app with $usedBy', async (app) => {
      // Arrange
      givenApp(app.webAclArn);
      givenWebAcls([OTHER_ACL, OWN_ACL]);
      wafMock.on(GetWebACLCommand).resolves({});
      wafMock
        .on(GetWebACLCommand, { Name: OWN_ACL.Name })
        .resolves({ WebACL: { Rules: [RATE_RULE] } as never });
      wafMock
        .on(ListResourcesForWebACLCommand, { WebACLArn: OWN_ACL.ARN })
        .resolves({ ResourceArns: [OTHER_APP_ARN] });

      // Act
      const { body } = await call('/firewall');

      // Assert
      expect(body?.firewall?.keptWebAcl).toEqual({
        name: OWN_ACL.Name,
        settings: expect.objectContaining({ ipProtection: null }) as FirewallSettings,
        rules: [expect.objectContaining({ name: 'rate', protection: null })],
        isUsedByOtherApps: true,
      });
    });

    it.each([
      { owner: 'the app', webAclName: OWN_ACL.Name, ipSetName: IPV4_SET.Name, isChanged: false },
      {
        owner: 'the app whose web ACL it is',
        webAclName: 'amplify-dother',
        ipSetName: 'amplify-dother-ipv4',
        isChanged: false,
      },
      { owner: 'somebody else', webAclName: OWN_ACL.Name, ipSetName: 'office', isChanged: true },
    ])(
      'should read an IP protection with the IP set of $owner as changed: $isChanged',
      async ({ webAclName, ipSetName, isChanged }) => {
        // Arrange
        givenApp(`${WAF_ARN_PREFIX}/webacl/${webAclName}/acl-3`);
        const ipSetArn = `${WAF_ARN_PREFIX}/ipset/${ipSetName}/set-3`;
        givenOwnWebAcl([
          {
            Name: 'IpAddressProtection',
            Priority: 0,
            Action: { Block: {} },
            Statement: { IPSetReferenceStatement: { ARN: ipSetArn } },
            VisibilityConfig: VISIBILITY,
          },
        ]);

        // Act
        const { body } = await call('/firewall');

        // Assert
        expect(body?.firewall?.rules).toEqual([expect.objectContaining({ isChanged })]);
        expect(body?.firewall?.settings.ipProtection).toEqual(
          isChanged ? null : { action: 'BLOCK', addresses: [] },
        );
      },
    );

    it.each([
      { users: [APP_ARN], isUsedByOtherApps: false },
      { users: [APP_ARN, OTHER_APP_ARN], isUsedByOtherApps: true },
    ])('should tell whether another app uses its web ACL: $isUsedByOtherApps', async (testCase) => {
      // Arrange
      givenApp(OWN_ACL.ARN);
      wafMock.on(ListResourcesForWebACLCommand).resolves({ ResourceArns: testCase.users });

      // Act
      const { body } = await call('/firewall');

      // Assert
      expect(body?.firewall?.webAcl?.isUsedByOtherApps).toBe(testCase.isUsedByOtherApps);
    });

    it('should read the switches and the IP addresses back from the web ACL', async () => {
      // Arrange
      givenApp(OWN_ACL.ARN);
      const rules = editFirewallRules(
        [],
        {
          amplifyRecommended: false,
          restrictDefaultDomain: true,
          ipProtection: { action: 'ALLOW', addresses: [] },
          countryProtection: null,
        },
        [IPV4_SET.ARN ?? ''],
        () => true,
      );
      wafMock
        .on(GetWebACLCommand, { Name: OWN_ACL.Name, Id: OWN_ACL.Id, Scope: 'CLOUDFRONT' })
        .resolves({ WebACL: { Rules: rules } as never });
      wafMock
        .on(GetIPSetCommand, { Name: IPV4_SET.Name, Id: IPV4_SET.Id })
        .resolves({ IPSet: { Addresses: ['192.0.2.0/24'] } as never });

      // Act
      const { body } = await call('/firewall');

      // Assert
      expect(body?.firewall).toMatchObject({
        webAcl: { name: OWN_ACL.Name, id: OWN_ACL.Id, arn: OWN_ACL.ARN, managedByPlayground: true },
        wafStatus: 'ASSOCIATION_SUCCESS',
        settings: {
          amplifyRecommended: false,
          restrictDefaultDomain: true,
          ipProtection: { action: 'ALLOW', addresses: ['192.0.2.0/24'] },
          countryProtection: null,
        },
        rules: [
          {
            name: 'RestrictAmplifyAppDomain',
            priority: 0,
            action: 'Block',
            managedRuleGroup: null,
            protection: 'restrictDefaultDomain',
            isChanged: false,
          },
          {
            name: 'IpAddressProtection',
            priority: 1,
            action: 'Block',
            managedRuleGroup: null,
            protection: 'ipProtection',
            isChanged: false,
          },
        ],
      });
    });
  });

  it('should tell the rules of somebody else and changed rules from its own', async () => {
    // Arrange
    givenApp(OWN_ACL.ARN);
    givenOwnWebAcl([
      { ...countryRule('Allow'), Name: 'germany', Priority: 0 },
      countryRule('Count'),
      RATE_RULE,
    ]);

    // Act
    const { body } = await call('/firewall');

    // Assert
    expect(body?.firewall?.settings.countryProtection).toBeNull();
    expect(body?.firewall?.rules).toEqual([
      expect.objectContaining({ name: 'germany', protection: null, isChanged: false }),
      expect.objectContaining({
        name: 'CountryProtection',
        action: 'Count',
        protection: 'countryProtection',
        isChanged: true,
      }),
      expect.objectContaining({ name: 'rate', protection: null, isChanged: false }),
    ]);
  });

  describe('POST /apps/:appId/firewall', () => {
    it('should create the IP set and the web ACL and associate it with the app', async () => {
      // Arrange
      givenApp();
      givenWebAcls([]);
      wafMock.on(AssociateWebACLCommand).resolves({});

      // Act
      const { status } = await call('/firewall', 'POST', NEW_FIREWALL);

      // Assert
      expect(status).toBe(201);
      expect(wafInputs(CreateIPSetCommand)).toEqual([
        {
          Name: `amplify-${APP_ID}-ipv4`,
          Scope: 'CLOUDFRONT',
          IPAddressVersion: 'IPV4',
          Addresses: ['192.0.2.0/24'],
        },
      ]);
      const created = wafInputs(CreateWebACLCommand)[0] as {
        Name: string;
        Rules: { Name: string }[];
      };
      expect(created.Name).toBe(`amplify-${APP_ID}`);
      expect(created.Rules.map((rule) => rule.Name)).toEqual([
        'AWS-AWSManagedRulesAmazonIpReputationList',
        'AWS-AWSManagedRulesCommonRuleSet',
        'AWS-AWSManagedRulesKnownBadInputsRuleSet',
        'IpAddressProtection',
      ]);
      expect(wafInputs(AssociateWebACLCommand)).toEqual([
        { WebACLArn: OWN_ACL.ARN, ResourceArn: APP_ARN },
      ]);
    });

    it('should associate an existing web ACL and delete the one Playground made', async () => {
      // Arrange
      givenApp(OWN_ACL.ARN);
      givenWebAcls([OWN_ACL, OTHER_ACL]);
      givenIpSets([IPV4_SET]);
      wafMock.on(AssociateWebACLCommand).resolves({});
      wafMock.on(DeleteWebACLCommand).resolves({});
      wafMock.on(DeleteIPSetCommand).resolves({});

      // Act
      const { status } = await call('/firewall', 'POST', {
        source: 'EXISTING',
        webAclArn: OTHER_ACL.ARN,
      });

      // Assert
      expect(status).toBe(201);
      expect(wafInputs(AssociateWebACLCommand)).toEqual([
        { WebACLArn: OTHER_ACL.ARN, ResourceArn: APP_ARN },
      ]);
      expect(wafInputs(DeleteWebACLCommand)).toEqual([
        { Name: OWN_ACL.Name, Id: OWN_ACL.Id, Scope: 'CLOUDFRONT', LockToken: 'acl-lock' },
      ]);
      expect(wafInputs(DeleteIPSetCommand)).toEqual([
        { Name: IPV4_SET.Name, Id: IPV4_SET.Id, Scope: 'CLOUDFRONT', LockToken: 'set-lock' },
      ]);
    });

    it('should refuse a regional web ACL and an address that is not a CIDR', async () => {
      const regional = await call('/firewall', 'POST', {
        source: 'EXISTING',
        webAclArn: 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/x/1',
      });
      const address = await call('/firewall', 'POST', {
        ...NEW_FIREWALL,
        ipProtection: { action: 'BLOCK', addresses: ['192.0.2.1'] },
      });

      expect(regional.status).toBe(400);
      expect(address.status).toBe(400);
      expect(address.body?.error?.message).toContain('Enter an IPv4 or IPv6 CIDR');
    });
  });

  describe('PUT /apps/:appId/firewall', () => {
    it('should update the web ACL with its lock token and drop an unused IP set', async () => {
      // Arrange
      givenApp(OWN_ACL.ARN);
      givenWebAcls([OWN_ACL]);
      givenIpSets([IPV4_SET, IPV6_SET]);
      wafMock.on(UpdateIPSetCommand).resolves({});
      wafMock.on(UpdateWebACLCommand).resolves({});
      wafMock.on(DeleteIPSetCommand).resolves({});

      // Act
      const { status } = await call('/firewall', 'PUT', NEW_FIREWALL);

      // Assert
      expect(status).toBe(200);
      expect(wafInputs(UpdateIPSetCommand)).toEqual([
        {
          Name: IPV4_SET.Name,
          Id: IPV4_SET.Id,
          Scope: 'CLOUDFRONT',
          Addresses: ['192.0.2.0/24'],
          LockToken: 'set-lock',
        },
      ]);
      expect(wafInputs(UpdateWebACLCommand)[0]).toMatchObject({
        Name: OWN_ACL.Name,
        Id: OWN_ACL.Id,
        LockToken: 'acl-lock',
      });
      expect(wafMock.commandCalls(AssociateWebACLCommand)).toHaveLength(0);
      expect(wafInputs(DeleteIPSetCommand)).toEqual([
        { Name: IPV6_SET.Name, Id: IPV6_SET.Id, Scope: 'CLOUDFRONT', LockToken: 'set-lock' },
      ]);
    });
  });

  describe('PUT /apps/:appId/firewall after a change in WAF', () => {
    const IP_RULE: Rule = {
      Name: 'IpAddressProtection',
      Priority: 3,
      Action: { Block: { CustomResponse: { ResponseCode: 404 } } },
      Statement: { IPSetReferenceStatement: { ARN: IPV4_SET.ARN } },
      VisibilityConfig: VISIBILITY,
    };
    const LOADED = {
      webAclArn: OWN_ACL.ARN,
      settings: {
        amplifyRecommended: false,
        restrictDefaultDomain: false,
        ipProtection: { action: 'BLOCK', addresses: ['192.0.2.0/24', '198.51.100.0/24'] },
        countryProtection: null,
      },
    };

    function givenStoredAddresses(addresses: string[]) {
      wafMock
        .on(GetIPSetCommand)
        .resolves({ IPSet: { Addresses: addresses } as never, LockToken: 'set-lock' });
    }

    beforeEach(() => {
      givenApp(OWN_ACL.ARN);
      givenWebAcls([OWN_ACL]);
      givenIpSets([IPV4_SET]);
      givenStoredAddresses(['198.51.100.0/24', '192.0.2.0/24']);
      wafMock.on(UpdateIPSetCommand).resolves({});
      wafMock.on(UpdateWebACLCommand).resolves({ NextLockToken: 'next-lock' });
      wafMock.on(DeleteIPSetCommand).resolves({});
    });

    it('should keep the rules and settings that the form does not know', async () => {
      // Arrange
      const settings = {
        DefaultAction: { Block: {} },
        TokenDomains: ['example.com'],
        CustomResponseBodies: { no: { ContentType: 'TEXT_PLAIN' as const, Content: 'no' } },
        Capacity: 702,
      };
      givenOwnWebAcl([IP_RULE, RATE_RULE], settings);

      // Act
      const { status } = await call('/firewall', 'PUT', {
        source: 'NEW',
        countryProtection: { action: 'BLOCK', countryCodes: ['KP'] },
        loaded: LOADED,
      });

      // Assert
      expect(status).toBe(200);
      const saved = wafInputs(UpdateWebACLCommand)[0] as WebACL;
      expect(saved).toMatchObject({
        DefaultAction: settings.DefaultAction,
        TokenDomains: settings.TokenDomains,
        CustomResponseBodies: settings.CustomResponseBodies,
      });
      expect(saved).not.toHaveProperty('Capacity');
      expect(saved.Rules?.slice(0, 2)).toEqual([IP_RULE, RATE_RULE]);
      expect(saved.Rules?.[2]).toMatchObject({ Name: 'CountryProtection', Priority: 8 });
      expect(wafInputs(UpdateIPSetCommand)).toEqual([]);
      expect(wafInputs(DeleteIPSetCommand)).toEqual([]);
    });

    it('should keep the custom response of an IP rule whose addresses change', async () => {
      // Arrange
      givenOwnWebAcl([IP_RULE]);

      // Act
      const { status } = await call('/firewall', 'PUT', {
        source: 'NEW',
        ipProtection: { action: 'ALLOW', addresses: ['203.0.113.0/24'] },
        loaded: LOADED,
      });

      // Assert
      expect(status).toBe(200);
      expect((wafInputs(UpdateWebACLCommand)[0] as WebACL).Rules).toEqual([
        { ...IP_RULE, Statement: { NotStatement: { Statement: IP_RULE.Statement } } },
      ]);
    });

    it('should refuse to undo a change of the same protection or of the web ACL', async () => {
      // Arrange
      givenOwnWebAcl([IP_RULE]);
      givenStoredAddresses(['192.0.2.0/24']);
      const input = { source: 'NEW', ipProtection: null };

      // Act
      const addressesChanged = await call('/firewall', 'PUT', { ...input, loaded: LOADED });
      const aclChanged = await call('/firewall', 'PUT', {
        ...input,
        loaded: { ...LOADED, webAclArn: OTHER_ACL.ARN },
      });

      // Assert
      for (const { status, body } of [addressesChanged, aclChanged]) {
        expect(status).toBe(409);
        expect(body?.error?.code).toBe('ChangedSinceOpened');
      }
      expect(wafMock.commandCalls(UpdateWebACLCommand)).toHaveLength(0);
    });

    /** What the form sends back of the web ACL that it was opened with. */
    function loadedFrom(rules: Rule[], settings: Partial<FirewallSettings> = {}) {
      return {
        webAclArn: OWN_ACL.ARN,
        settings: {
          ...LOADED.settings,
          ipProtection: null,
          ...settings,
        },
        ownRules: Object.fromEntries(rules.map((rule) => [rule.Name, ruleFingerprint(rule)])),
      };
    }
    const RESTRICT_RULES = editFirewallRules([], { restrictDefaultDomain: true }, [], () => true);
    const RECOMMENDED_RULES = editFirewallRules([], { amplifyRecommended: true }, [], () => true);
    const NEW_COUNTRIES = { action: 'BLOCK' as const, countryCodes: ['FR'] };

    it.each([
      {
        change: 'the switch was turned on',
        opened: [],
        now: RESTRICT_RULES,
        settings: {},
        input: { restrictDefaultDomain: true },
        subject: 'The restriction of amplifyapp.com',
      },
      {
        change: 'the rule was set to Count',
        opened: RECOMMENDED_RULES,
        now: RECOMMENDED_RULES.map((rule) => ({ ...rule, OverrideAction: { Count: {} } })),
        settings: { amplifyRecommended: true },
        input: { amplifyRecommended: false },
        subject: 'The Amplify-recommended protection',
      },
      {
        change: 'a changed rule was changed again',
        opened: [countryRule('Count')],
        now: [countryRule('Allow')],
        settings: {},
        input: { countryProtection: NEW_COUNTRIES },
        subject: 'The country protection',
      },
      {
        change: 'the response of the rule was changed',
        opened: [countryRule('Block')],
        now: [
          { ...countryRule('Block'), Action: { Block: { CustomResponse: { ResponseCode: 404 } } } },
        ],
        settings: { countryProtection: { action: 'BLOCK' as const, countryCodes: ['DE'] } },
        input: { countryProtection: NEW_COUNTRIES },
        subject: 'The country protection',
      },
    ])('should refuse the save of a switch when $change', async (testCase) => {
      // Arrange
      givenOwnWebAcl(testCase.now);

      // Act
      const { status, body } = await call('/firewall', 'PUT', {
        source: 'NEW',
        ...testCase.input,
        loaded: loadedFrom(testCase.opened, testCase.settings),
      });

      // Assert
      expect(status).toBe(409);
      expect(body?.error?.message).toContain(`${testCase.subject} changed`);
      expect(wafMock.commandCalls(UpdateWebACLCommand)).toHaveLength(0);
    });

    it('should save on the rules as they are now when only rules of somebody else changed', async () => {
      // Arrange: since the form was opened, one foreign rule was changed and another one added
      const opened = [RATE_RULE, countryRule('Block')];
      const changedRate: Rule = { ...RATE_RULE, Priority: 1, Action: { Count: {} } };
      const added: Rule = { ...countryRule('Allow'), Name: 'germany', Priority: 0 };
      givenOwnWebAcl([added, changedRate, countryRule('Block')]);

      // Act
      const { status } = await call('/firewall', 'PUT', {
        source: 'NEW',
        countryProtection: NEW_COUNTRIES,
        loaded: loadedFrom(opened, {
          countryProtection: { action: 'BLOCK', countryCodes: ['DE'] },
        }),
      });

      // Assert
      expect(status).toBe(200);
      expect((wafInputs(UpdateWebACLCommand)[0] as WebACL).Rules).toEqual([
        added,
        changedRate,
        countryRule('Block', ['FR']),
      ]);
    });

    it('should save another switch when the rule of this one changed', async () => {
      // Arrange
      givenOwnWebAcl([countryRule('Allow')]);

      // Act
      const { status } = await call('/firewall', 'PUT', {
        source: 'NEW',
        restrictDefaultDomain: true,
        loaded: loadedFrom([countryRule('Block')], {
          countryProtection: { action: 'BLOCK', countryCodes: ['DE'] },
        }),
      });

      // Assert
      expect(status).toBe(200);
      expect((wafInputs(UpdateWebACLCommand)[0] as WebACL).Rules).toEqual([
        countryRule('Allow'),
        { ...RESTRICT_RULES[0], Priority: 6 },
      ]);
    });

    it('should keep an IP set that another rule names', async () => {
      // Arrange
      const scopedRate: Rule = {
        ...RATE_RULE,
        Statement: {
          RateBasedStatement: {
            Limit: 500,
            AggregateKeyType: 'IP',
            ScopeDownStatement: IP_RULE.Statement,
          },
        },
      };
      givenOwnWebAcl([IP_RULE, scopedRate]);

      // Act
      const { status, body } = await call('/firewall', 'PUT', {
        source: 'NEW',
        ipProtection: null,
        loaded: LOADED,
      });

      // Assert
      expect(status).toBe(200);
      expect((wafInputs(UpdateWebACLCommand)[0] as WebACL).Rules).toEqual([scopedRate]);
      expect(wafInputs(DeleteIPSetCommand)).toEqual([]);
      expect(body?.keptIpSets).toEqual([IPV4_SET.Name]);
    });

    it('should save and name the IP set that another web ACL uses', async () => {
      // Arrange
      givenOwnWebAcl([IP_RULE]);
      givenIpSetInUse(IPV4_SET);

      // Act
      const { status, body } = await call('/firewall', 'PUT', {
        source: 'NEW',
        ipProtection: null,
        loaded: LOADED,
      });

      // Assert
      expect(status).toBe(200);
      expect((wafInputs(UpdateWebACLCommand)[0] as WebACL).Rules).toEqual([]);
      expect(body?.keptIpSets).toEqual([IPV4_SET.Name]);
    });

    describe('with an IP set that rules of somebody else use', () => {
      const SECOND_SET: IPSetSummary = {
        Name: `${IPV4_SET.Name}-2`,
        Id: 'set-42',
        ARN: `${WAF_ARN_PREFIX}/ipset/${IPV4_SET.Name}-2/set-42`,
      };
      const FOREIGN_RULE: Rule = { ...IP_RULE, Name: 'office', Action: { Allow: {} } };
      const NEW_LIST = { action: 'BLOCK', addresses: ['203.0.113.0/24'] };

      function givenOtherWebAcl(rules: Rule[]) {
        givenWebAcls([OWN_ACL, OTHER_ACL]);
        wafMock
          .on(GetWebACLCommand, { Name: OTHER_ACL.Name })
          .resolves({ WebACL: { Rules: rules } as never });
      }

      function expectSecondSetCreated() {
        expect(wafInputs(UpdateIPSetCommand)).toEqual([]);
        expect(wafInputs(CreateIPSetCommand)).toEqual([
          expect.objectContaining({ Name: SECOND_SET.Name, Addresses: NEW_LIST.addresses }),
        ]);
      }

      beforeEach(() => {
        wafMock.on(CreateIPSetCommand).resolves({ Summary: SECOND_SET });
        wafMock.on(AssociateWebACLCommand).resolves({});
        givenIpSetInUse(IPV4_SET);
      });

      it.each(['web ACL', 'rule group'])(
        'should put a changed list into a second set when a %s uses the first',
        async (user) => {
          // Arrange
          givenOwnWebAcl([IP_RULE]);
          if (user === 'web ACL') givenOtherWebAcl([FOREIGN_RULE]);
          else {
            const group = { Name: 'office-rules', Id: 'group-1' };
            wafMock.on(ListRuleGroupsCommand).resolves({ RuleGroups: [group] });
            wafMock
              .on(GetRuleGroupCommand, group)
              .resolves({ RuleGroup: { Rules: [FOREIGN_RULE] } as never });
          }

          // Act
          const { status, body } = await call('/firewall', 'PUT', {
            source: 'NEW',
            ipProtection: NEW_LIST,
            loaded: LOADED,
          });

          // Assert
          expect(status).toBe(200);
          expectSecondSetCreated();
          expect((wafInputs(UpdateWebACLCommand)[0] as WebACL).Rules).toEqual([
            { ...IP_RULE, Statement: { IPSetReferenceStatement: { ARN: SECOND_SET.ARN } } },
          ]);
          expect(body?.keptIpSets).toEqual([IPV4_SET.Name]);
        },
      );

      it('should turn the protection on with a second set and leave the kept one alone', async () => {
        // Arrange: the app has no web ACL, and its earlier IP set stayed for another one
        givenApp();
        givenOtherWebAcl([FOREIGN_RULE]);
        givenWebAcls([OTHER_ACL]);

        // Act
        const { status, body } = await call('/firewall', 'POST', {
          ...NEW_FIREWALL,
          ipProtection: NEW_LIST,
        });

        // Assert
        expect(status).toBe(201);
        expectSecondSetCreated();
        expect(body?.keptIpSets).toEqual([]);
      });

      it('should keep the set when only the action changes', async () => {
        // Arrange
        givenOwnWebAcl([IP_RULE]);
        givenOtherWebAcl([FOREIGN_RULE]);

        // Act
        const { body } = await call('/firewall', 'PUT', {
          source: 'NEW',
          ipProtection: { ...LOADED.settings.ipProtection, action: 'ALLOW' },
          loaded: LOADED,
        });

        // Assert
        expect(wafInputs(CreateIPSetCommand)).toEqual([]);
        expect(wafInputs(UpdateIPSetCommand)).toEqual([]);
        expect((wafInputs(UpdateWebACLCommand)[0] as WebACL).Rules).toEqual([
          { ...IP_RULE, Statement: { NotStatement: { Statement: IP_RULE.Statement } } },
        ]);
        expect(body?.keptIpSets).toEqual([]);
      });

      it('should change the second set in place once it has one', async () => {
        // Arrange
        givenIpSets([IPV4_SET, SECOND_SET]);
        givenOwnWebAcl([
          { ...IP_RULE, Statement: { IPSetReferenceStatement: { ARN: SECOND_SET.ARN } } },
        ]);
        givenOtherWebAcl([FOREIGN_RULE]);

        // Act
        const { status, body } = await call('/firewall', 'PUT', {
          source: 'NEW',
          ipProtection: NEW_LIST,
          loaded: LOADED,
        });

        // Assert
        expect(status).toBe(200);
        expect(wafInputs(CreateIPSetCommand)).toEqual([]);
        expect(wafInputs(UpdateIPSetCommand)).toEqual([
          expect.objectContaining({ Name: SECOND_SET.Name, Addresses: NEW_LIST.addresses }),
        ]);
        expect(body?.keptIpSets).toEqual([]);
      });
    });

    it('should not use a kept web ACL again when its protections changed meanwhile', async () => {
      // Arrange: the app has no firewall, and somebody added an address to the kept one
      givenApp();
      givenOwnWebAcl([IP_RULE, RATE_RULE]);
      const settings = {
        ...LOADED.settings,
        ipProtection: { action: 'BLOCK', addresses: ['192.0.2.0/24'] },
      };

      // Act
      const { status, body } = await call('/firewall', 'POST', {
        ...NEW_FIREWALL,
        loaded: { webAclArn: null, settings },
      });

      // Assert
      expect(status).toBe(409);
      expect(body?.error?.message).toContain('The IP address protection changed');
      expect(wafMock.commandCalls(UpdateIPSetCommand)).toHaveLength(0);
      expect(wafMock.commandCalls(UpdateWebACLCommand)).toHaveLength(0);
    });

    it('should put the old addresses back when WAF refuses the rules', async () => {
      // Arrange
      givenOwnWebAcl([IP_RULE]);
      wafMock.on(UpdateWebACLCommand).rejects(new Error('The rules need too much capacity'));

      // Act
      const { status } = await call('/firewall', 'PUT', {
        source: 'NEW',
        ipProtection: { action: 'BLOCK', addresses: ['203.0.113.0/24'] },
        loaded: LOADED,
      });

      // Assert
      expect(status).toBe(500);
      const addresses = wafInputs(UpdateIPSetCommand).map(
        (input) => (input as { Addresses: string[] }).Addresses,
      );
      expect(addresses).toEqual([['203.0.113.0/24'], ['198.51.100.0/24', '192.0.2.0/24']]);
    });
  });

  describe('DELETE /apps/:appId/firewall', () => {
    it('should succeed and name the IP set that another web ACL uses', async () => {
      // Arrange
      givenApp(OWN_ACL.ARN);
      givenWebAcls([OWN_ACL]);
      givenIpSets([IPV4_SET, IPV6_SET]);
      wafMock.on(DisassociateWebACLCommand).resolves({});
      wafMock.on(DeleteWebACLCommand).resolves({});
      wafMock.on(DeleteIPSetCommand).resolves({});
      givenIpSetInUse(IPV4_SET);

      // Act
      const { status, body } = await call('/firewall', 'DELETE');

      // Assert: the other IP set goes
      expect([status, body]).toEqual([200, { keptIpSets: [IPV4_SET.Name] }]);
      expect(wafInputs(DeleteIPSetCommand)).toContainEqual(
        expect.objectContaining({ Name: IPV6_SET.Name }),
      );
    });

    it('should say that the firewall is gone when the clean-up fails', async () => {
      givenApp(OWN_ACL.ARN);
      givenWebAcls([OWN_ACL]);
      wafMock.on(DisassociateWebACLCommand).resolves({});
      wafMock.on(DeleteWebACLCommand).rejects(new Error('The lock token is old.'));

      const { status, body } = await call('/firewall', 'DELETE');

      expect(status).toBe(500);
      expect(body?.error?.message).toContain('The app no longer has a firewall');
    });

    it.each([
      { content: 'a rule that somebody added', rules: [countryRule('Block'), RATE_RULE] },
      { content: 'its own rule with another action', rules: [countryRule('Count')] },
      {
        content: 'its own rule with another statement',
        rules: [{ ...countryRule('Block'), Statement: RATE_RULE.Statement }],
      },
    ])('should keep the web ACL and the IP sets when it holds $content', async ({ rules }) => {
      // Arrange
      givenApp(OWN_ACL.ARN);
      givenWebAcls([OWN_ACL]);
      givenOwnWebAcl(rules);
      givenIpSets([IPV4_SET]);
      wafMock.on(DisassociateWebACLCommand).resolves({});

      // Act
      const { status } = await call('/firewall', 'DELETE');

      // Assert
      expect(status).toBe(200);
      expect(wafInputs(DisassociateWebACLCommand)).toEqual([{ ResourceArn: APP_ARN }]);
      expect(wafMock.commandCalls(DeleteWebACLCommand)).toHaveLength(0);
      expect(wafMock.commandCalls(DeleteIPSetCommand)).toHaveLength(0);
    });

    it.each([
      { content: 'no rule', rules: [] },
      { content: 'only its own rules', rules: [countryRule('Block')] },
      {
        content: 'its own rule with a custom response',
        rules: [
          {
            ...countryRule('Block'),
            Action: { Block: { CustomResponse: { ResponseCode: 451 } } },
          },
        ],
      },
    ])('should delete the web ACL and the IP sets when it holds $content', async ({ rules }) => {
      // Arrange
      givenApp(OWN_ACL.ARN);
      givenWebAcls([OWN_ACL]);
      givenOwnWebAcl(rules);
      givenIpSets([IPV4_SET]);
      wafMock.on(DisassociateWebACLCommand).resolves({});
      wafMock.on(DeleteWebACLCommand).resolves({});
      wafMock.on(DeleteIPSetCommand).resolves({});

      // Act
      const { status } = await call('/firewall', 'DELETE');

      // Assert
      expect(status).toBe(200);
      expect(wafInputs(DisassociateWebACLCommand)).toEqual([{ ResourceArn: APP_ARN }]);
      expect(wafMock.commandCalls(DeleteWebACLCommand)).toHaveLength(1);
      expect(wafMock.commandCalls(DeleteIPSetCommand)).toHaveLength(1);
    });

    it('should keep the web ACL Playground made while another app uses it', async () => {
      // Arrange
      givenApp(OWN_ACL.ARN);
      givenWebAcls([OWN_ACL]);
      wafMock.on(DisassociateWebACLCommand).resolves({});
      wafMock.on(ListResourcesForWebACLCommand).resolves({ ResourceArns: [OTHER_APP_ARN] });

      // Act
      const { status } = await call('/firewall', 'DELETE');

      // Assert
      expect(status).toBe(200);
      expect(wafMock.commandCalls(DeleteWebACLCommand)).toHaveLength(0);
    });
  });

  it('should list the global web ACLs for "Use existing WAF configuration"', async () => {
    givenWebAcls([{ ...OTHER_ACL, Description: 'Shared' }]);

    const { body } = await call('/web-acls');

    expect(body?.webAcls).toEqual([
      { name: 'shared', id: 'acl-2', arn: OTHER_ACL.ARN, description: 'Shared' },
    ]);
  });
});
