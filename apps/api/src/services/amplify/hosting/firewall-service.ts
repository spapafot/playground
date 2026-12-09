import { GetAppCommand, type App } from '@aws-sdk/client-amplify';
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
  type IPAddressVersion,
  type IPSetSummary,
  type Rule,
  type Scope,
  type WAFV2Client,
  type WebACLSummary,
} from '@aws-sdk/client-wafv2';
import type { AmplifyContext } from '../amplify-context.js';
import {
  buildFirewallRules,
  parseFirewallRules,
  splitAddresses,
  type FirewallSettings,
  type IpProtection,
} from './firewall-rules.js';

/** Amplify apps are global, so their web ACLs and IP sets have the CloudFront scope. */
const SCOPE: Scope = 'CLOUDFRONT';
const LIST_LIMIT = 100;
const ARN_RESOURCE_INDEX = 5;
const IP_ADDRESS_VERSIONS: readonly IPAddressVersion[] = ['IPV4', 'IPV6'];
const NO_SETTINGS: FirewallSettings = {
  amplifyRecommended: false,
  restrictDefaultDomain: false,
  ipProtection: null,
  countryProtection: null,
};

export interface WebAclSummaryDto {
  name: string;
  id: string;
  arn: string;
  description: string | null;
}

export interface FirewallRuleDto {
  name: string;
  priority: number;
  /** "Block", "Allow", "Count", "Captcha" or "Challenge"; null for a rule group. */
  action: string | null;
  /** "AWS/<group name>" for a managed rule group. */
  managedRuleGroup: string | null;
}

export interface FirewallDto {
  /** Null when no web ACL is associated with the app ("Not enabled"). */
  webAcl: { name: string; id: string; arn: string; managedByPlayground: boolean } | null;
  /** ASSOCIATING, ASSOCIATION_SUCCESS, ASSOCIATION_FAILED, DISASSOCIATING, ... */
  wafStatus: string | null;
  statusReason: string | null;
  /** The Add firewall switches as the web ACL's rules set them. */
  settings: FirewallSettings;
  rules: FirewallRuleDto[];
}

/** Add firewall: "Create new" with the switches, or "Use existing WAF configuration". */
export type FirewallInput =
  ({ source: 'NEW' } & FirewallSettings) | { source: 'EXISTING'; webAclArn: string };

interface WafResourceId {
  name: string;
  id: string;
  scope: Scope;
}

/** The web ACL Playground creates for an app; only this one is ever changed or deleted. */
export function firewallWebAclName(appId: string): string {
  return `amplify-${appId}`;
}

function ipSetName(appId: string, version: IPAddressVersion): string {
  return `amplify-${appId}-${version.toLowerCase()}`;
}

/** arn:aws:wafv2:<region>:<account>:global/webacl/<name>/<id> (regional ones say "regional"). */
function parseWafArn(arn: string): WafResourceId | null {
  const resource = arn.split(':').slice(ARN_RESOURCE_INDEX).join(':');
  const [scopePart, , name, id] = resource.split('/');
  if (!name || !id) return null;
  return { name, id, scope: scopePart === 'global' ? 'CLOUDFRONT' : 'REGIONAL' };
}

/** The WAF lists answer a NextMarker even on their last page, so an empty page ends them. */
async function collectPages<Item>(
  fetchPage: (marker: string | undefined) => Promise<{ items: Item[]; nextMarker?: string }>,
): Promise<Item[]> {
  const items: Item[] = [];
  const seenMarkers = new Set<string>();
  let marker: string | undefined;
  do {
    const page = await fetchPage(marker);
    items.push(...page.items);
    marker = page.items.length > 0 ? page.nextMarker : undefined;
    if (marker && seenMarkers.has(marker)) break;
    if (marker) seenMarkers.add(marker);
  } while (marker);
  return items;
}

function listCloudFrontWebAcls(client: WAFV2Client): Promise<WebACLSummary[]> {
  return collectPages(async (marker) => {
    const page = await client.send(
      new ListWebACLsCommand({ Scope: SCOPE, Limit: LIST_LIMIT, NextMarker: marker }),
    );
    return { items: page.WebACLs ?? [], nextMarker: page.NextMarker };
  });
}

async function listOwnIpSets(
  client: WAFV2Client,
  appId: string,
): Promise<Map<IPAddressVersion, IPSetSummary>> {
  const ipSets = await collectPages(async (marker) => {
    const page = await client.send(
      new ListIPSetsCommand({ Scope: SCOPE, Limit: LIST_LIMIT, NextMarker: marker }),
    );
    return { items: page.IPSets ?? [], nextMarker: page.NextMarker };
  });
  const own = new Map<IPAddressVersion, IPSetSummary>();
  for (const version of IP_ADDRESS_VERSIONS) {
    const ipSet = ipSets.find((candidate) => candidate.Name === ipSetName(appId, version));
    if (ipSet) own.set(version, ipSet);
  }
  return own;
}

async function readIpAddresses(client: WAFV2Client, ipSetArns: string[]): Promise<string[]> {
  const addresses: string[] = [];
  for (const arn of ipSetArns) {
    const ipSet = parseWafArn(arn);
    if (!ipSet) continue;
    const { IPSet } = await client.send(
      new GetIPSetCommand({ Name: ipSet.name, Id: ipSet.id, Scope: ipSet.scope }),
    );
    addresses.push(...(IPSet?.Addresses ?? []));
  }
  return addresses;
}

function toFirewallRuleDto(rule: Rule): FirewallRuleDto {
  const group = rule.Statement?.ManagedRuleGroupStatement;
  return {
    name: rule.Name ?? '',
    priority: rule.Priority ?? 0,
    action: rule.Action ? (Object.keys(rule.Action)[0] ?? null) : null,
    managedRuleGroup: group ? `${group.VendorName}/${group.Name}` : null,
  };
}

async function getAppRecord(context: AmplifyContext, appId: string): Promise<Partial<App>> {
  const { app } = await context.amplify().send(new GetAppCommand({ appId }));
  return app ?? {};
}

export async function getFirewall(context: AmplifyContext, appId: string): Promise<FirewallDto> {
  const wafConfiguration = (await getAppRecord(context, appId)).wafConfiguration;
  const status = {
    wafStatus: wafConfiguration?.wafStatus ?? null,
    statusReason: wafConfiguration?.statusReason ?? null,
  };
  const webAclArn = wafConfiguration?.webAclArn;
  const webAclId = webAclArn ? parseWafArn(webAclArn) : null;
  if (!webAclArn || !webAclId) return { webAcl: null, ...status, settings: NO_SETTINGS, rules: [] };

  const client = context.wafv2();
  const { WebACL: webAcl } = await client.send(
    new GetWebACLCommand({ Name: webAclId.name, Id: webAclId.id, Scope: webAclId.scope }),
  );
  const rules = webAcl?.Rules ?? [];
  const parsed = parseFirewallRules(rules);
  const ipProtection: IpProtection | null = parsed.ipProtection
    ? {
        action: parsed.ipProtection.action,
        addresses: await readIpAddresses(client, parsed.ipProtection.ipSetArns),
      }
    : null;
  return {
    webAcl: {
      name: webAclId.name,
      id: webAclId.id,
      arn: webAclArn,
      managedByPlayground: webAclId.name === firewallWebAclName(appId),
    },
    ...status,
    settings: { ...parsed, ipProtection },
    rules: rules.map(toFirewallRuleDto),
  };
}

/** The web ACLs "Use existing WAF configuration" offers. */
export async function listWebAcls(context: AmplifyContext): Promise<WebAclSummaryDto[]> {
  const webAcls = await listCloudFrontWebAcls(context.wafv2());
  return webAcls.map((webAcl) => ({
    name: webAcl.Name ?? '',
    id: webAcl.Id ?? '',
    arn: webAcl.ARN ?? '',
    description: webAcl.Description || null,
  }));
}

async function findOwnWebAcl(
  client: WAFV2Client,
  appId: string,
): Promise<WebACLSummary | undefined> {
  const webAcls = await listCloudFrontWebAcls(client);
  return webAcls.find((webAcl) => webAcl.Name === firewallWebAclName(appId));
}

/** Creates or updates the app's IP sets; answers the ARNs in use and the sets left unused. */
async function syncIpSets(
  client: WAFV2Client,
  appId: string,
  ipProtection: IpProtection | null,
): Promise<{ inUse: string[]; unused: IPSetSummary[] }> {
  const existing = await listOwnIpSets(client, appId);
  const addressesByVersion = splitAddresses(ipProtection?.addresses ?? []);
  const inUse: string[] = [];
  const unused: IPSetSummary[] = [];
  for (const version of IP_ADDRESS_VERSIONS) {
    const addresses = version === 'IPV4' ? addressesByVersion.ipv4 : addressesByVersion.ipv6;
    const ipSet = existing.get(version);
    if (addresses.length === 0) {
      if (ipSet) unused.push(ipSet);
      continue;
    }
    if (ipSet?.Name && ipSet.Id && ipSet.ARN) {
      const { LockToken } = await client.send(
        new GetIPSetCommand({ Name: ipSet.Name, Id: ipSet.Id, Scope: SCOPE }),
      );
      await client.send(
        new UpdateIPSetCommand({
          Name: ipSet.Name,
          Id: ipSet.Id,
          Scope: SCOPE,
          Addresses: addresses,
          LockToken,
        }),
      );
      inUse.push(ipSet.ARN);
      continue;
    }
    const { Summary } = await client.send(
      new CreateIPSetCommand({
        Name: ipSetName(appId, version),
        Scope: SCOPE,
        IPAddressVersion: version,
        Addresses: addresses,
      }),
    );
    inUse.push(Summary?.ARN ?? '');
  }
  return { inUse, unused };
}

async function deleteIpSets(client: WAFV2Client, ipSets: IPSetSummary[]): Promise<void> {
  for (const ipSet of ipSets) {
    const { LockToken } = await client.send(
      new GetIPSetCommand({ Name: ipSet.Name, Id: ipSet.Id, Scope: SCOPE }),
    );
    await client.send(
      new DeleteIPSetCommand({ Name: ipSet.Name, Id: ipSet.Id, Scope: SCOPE, LockToken }),
    );
  }
}

/** Deletes the app's own web ACL and IP sets, unless another app still uses the web ACL. */
async function deleteOwnWebAcl(
  client: WAFV2Client,
  appId: string,
  webAcl: WebACLSummary,
): Promise<void> {
  const { ResourceArns: users } = await client.send(
    new ListResourcesForWebACLCommand({ WebACLArn: webAcl.ARN, ResourceType: 'AMPLIFY' }),
  );
  if (users && users.length > 0) return;
  const { LockToken } = await client.send(
    new GetWebACLCommand({ Name: webAcl.Name, Id: webAcl.Id, Scope: SCOPE }),
  );
  await client.send(
    new DeleteWebACLCommand({ Name: webAcl.Name, Id: webAcl.Id, Scope: SCOPE, LockToken }),
  );
  // An IP set can go only once no web ACL references it
  await deleteIpSets(client, [...(await listOwnIpSets(client, appId)).values()]);
}

async function saveOwnWebAcl(
  client: WAFV2Client,
  appId: string,
  existing: WebACLSummary | undefined,
  rules: Rule[],
): Promise<string> {
  const name = firewallWebAclName(appId);
  const definition = {
    Name: name,
    Scope: SCOPE,
    DefaultAction: { Allow: {} },
    Rules: rules,
    Description: `Amplify Hosting firewall of app ${appId}`,
    VisibilityConfig: {
      SampledRequestsEnabled: true,
      CloudWatchMetricsEnabled: true,
      MetricName: name,
    },
  };
  if (existing?.Id && existing.ARN) {
    const { LockToken } = await client.send(
      new GetWebACLCommand({ Name: name, Id: existing.Id, Scope: SCOPE }),
    );
    await client.send(new UpdateWebACLCommand({ ...definition, Id: existing.Id, LockToken }));
    return existing.ARN;
  }
  const { Summary } = await client.send(new CreateWebACLCommand(definition));
  return Summary?.ARN ?? '';
}

/**
 * Saves Add firewall (and its edit). "Create new" creates or updates the app's own web ACL and
 * IP sets; "existing" associates the chosen web ACL and drops the app's own. Associating another
 * web ACL replaces the app's current one.
 */
export async function applyFirewall(
  context: AmplifyContext,
  appId: string,
  input: FirewallInput,
): Promise<FirewallDto> {
  const app = await getAppRecord(context, appId);
  const appArn = app.appArn ?? '';
  const currentWebAclArn = app.wafConfiguration?.webAclArn;
  const client = context.wafv2();
  const ownWebAcl = await findOwnWebAcl(client, appId);

  if (input.source === 'EXISTING') {
    if (currentWebAclArn !== input.webAclArn) {
      await client.send(
        new AssociateWebACLCommand({ WebACLArn: input.webAclArn, ResourceArn: appArn }),
      );
    }
    if (ownWebAcl && ownWebAcl.ARN !== input.webAclArn) {
      await deleteOwnWebAcl(client, appId, ownWebAcl);
    }
    return getFirewall(context, appId);
  }

  const ipSets = await syncIpSets(client, appId, input.ipProtection);
  const webAclArn = await saveOwnWebAcl(
    client,
    appId,
    ownWebAcl,
    buildFirewallRules(input, ipSets.inUse),
  );
  if (currentWebAclArn !== webAclArn) {
    await client.send(new AssociateWebACLCommand({ WebACLArn: webAclArn, ResourceArn: appArn }));
  }
  await deleteIpSets(client, ipSets.unused);
  return getFirewall(context, appId);
}

/** "Remove firewall": disassociates the web ACL and deletes the one Playground created. */
export async function removeFirewall(context: AmplifyContext, appId: string): Promise<void> {
  const app = await getAppRecord(context, appId);
  const client = context.wafv2();
  if (app.wafConfiguration?.webAclArn) {
    await client.send(new DisassociateWebACLCommand({ ResourceArn: app.appArn }));
  }
  const ownWebAcl = await findOwnWebAcl(client, appId);
  if (ownWebAcl) await deleteOwnWebAcl(client, appId, ownWebAcl);
}
