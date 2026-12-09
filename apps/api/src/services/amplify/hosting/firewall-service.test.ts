import { AmplifyClient, GetAppCommand } from '@aws-sdk/client-amplify';
import {
  AssociateWebACLCommand,
  CreateIPSetCommand,
  CreateWebACLCommand,
  DeleteIPSetCommand,
  DeleteWebACLCommand,
  DisassociateWebACLCommand,
  GetIPSetCommand,
  GetWebACLCommand,
  ListIPSetsCommand,
  ListResourcesForWebACLCommand,
  ListWebACLsCommand,
  UpdateIPSetCommand,
  UpdateWebACLCommand,
  WAFV2Client,
  type IPSetSummary,
  type WebACLSummary,
} from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestApp } from '../amplify-test-utils.js';
import { buildFirewallRules } from './firewall-rules.js';
import type { FirewallDto, WebAclSummaryDto } from './firewall-service.js';
import { createHostingRoutes } from './routes.js';

const APP_ID = 'd1a2b3c4';
const APP_ARN = `arn:aws:amplify:us-east-1:000000000000:apps/${APP_ID}`;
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
const amplifyMock = mockClient(AmplifyClient);
const wafMock = mockClient(WAFV2Client);

interface Body {
  firewall?: FirewallDto;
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

function wafInputs(command: new (...args: never[]) => unknown) {
  return wafMock
    .commandCalls(command as never)
    .map((call) => (call.args[0] as { input: unknown }).input);
}

beforeEach(() => {
  amplifyMock.reset();
  wafMock.reset();
  wafMock.on(GetWebACLCommand).resolves({ WebACL: { Rules: [] } as never, LockToken: 'acl-lock' });
  wafMock
    .on(GetIPSetCommand)
    .resolves({ IPSet: { Addresses: [] } as never, LockToken: 'set-lock' });
  wafMock.on(CreateIPSetCommand).resolves({ Summary: IPV4_SET });
  wafMock.on(CreateWebACLCommand).resolves({ Summary: OWN_ACL });
  wafMock.on(ListResourcesForWebACLCommand).resolves({ ResourceArns: [] });
  givenIpSets([]);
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
      });
    });

    it('should read the switches and the IP addresses back from the web ACL', async () => {
      // Arrange
      givenApp(OWN_ACL.ARN);
      const rules = buildFirewallRules(
        {
          amplifyRecommended: false,
          restrictDefaultDomain: true,
          ipProtection: { action: 'ALLOW', addresses: [] },
          countryProtection: null,
        },
        [IPV4_SET.ARN ?? ''],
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
          },
          { name: 'IpAddressProtection', priority: 1, action: 'Block', managedRuleGroup: null },
        ],
      });
    });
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

  describe('DELETE /apps/:appId/firewall', () => {
    it('should disassociate the web ACL and delete the one Playground made', async () => {
      // Arrange
      givenApp(OWN_ACL.ARN);
      givenWebAcls([OWN_ACL]);
      wafMock.on(DisassociateWebACLCommand).resolves({});
      wafMock.on(DeleteWebACLCommand).resolves({});

      // Act
      const { status } = await call('/firewall', 'DELETE');

      // Assert
      expect(status).toBe(204);
      expect(wafInputs(DisassociateWebACLCommand)).toEqual([{ ResourceArn: APP_ARN }]);
      expect(wafMock.commandCalls(DeleteWebACLCommand)).toHaveLength(1);
    });

    it('should keep the web ACL Playground made while another app uses it', async () => {
      // Arrange
      givenApp(OWN_ACL.ARN);
      givenWebAcls([OWN_ACL]);
      wafMock.on(DisassociateWebACLCommand).resolves({});
      wafMock
        .on(ListResourcesForWebACLCommand)
        .resolves({ ResourceArns: ['arn:aws:amplify:us-east-1:000000000000:apps/dother'] });

      // Act
      const { status } = await call('/firewall', 'DELETE');

      // Assert
      expect(status).toBe(204);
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
