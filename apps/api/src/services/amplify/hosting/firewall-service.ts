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
  WAFAssociatedItemException,
  type IPAddressVersion,
  type IPSetSummary,
  type Rule,
  type Scope,
  type UpdateWebACLCommandInput,
  type WAFV2Client,
  type WebACL,
  type WebACLSummary,
} from '@aws-sdk/client-wafv2';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { afterFinalStep } from '../../shared/reported-rollback.js';
import { type OnFailure, withRollback } from '../../shared/with-rollback.js';
import type { AmplifyContext } from '../amplify-context.js';
import {
  editFirewallRules,
  FIREWALL_SWITCHES,
  isCountOnly,
  isPlaygroundRule,
  parseFirewallRules,
  ruleFingerprint,
  splitAddresses,
  switchFingerprints,
  switchOfRule,
  type FirewallSettings,
  type FirewallSwitch,
  type IpProtection,
  type IsOwnIpSet,
} from './firewall-rules.js';

/** Amplify apps are global, so their web ACLs and IP sets have the CloudFront scope. */
const SCOPE: Scope = 'CLOUDFRONT';
const LIST_LIMIT = 100;
/** Before the app ID in the name of a web ACL that Playground makes. */
const OWN_NAME_PREFIX = 'amplify-';
const ARN_RESOURCE_INDEX = 5;
const IP_ADDRESS_VERSIONS: readonly IPAddressVersion[] = ['IPV4', 'IPV6'];
/** What GetWebACL answers and UpdateWebACL does not take. */
const READ_ONLY_WEB_ACL_FIELDS: ReadonlySet<string> = new Set([
  'ARN',
  'Capacity',
  'LabelNamespace',
  'ManagedByFirewallManager',
  'PostProcessFirewallManagerRuleGroups',
  'PreProcessFirewallManagerRuleGroups',
  'RetrofittedByFirewallManager',
]);
const PROTECTION_LABELS: Readonly<Record<FirewallSwitch, string>> = {
  amplifyRecommended: 'The Amplify-recommended protection',
  restrictDefaultDomain: 'The restriction of amplifyapp.com',
  ipProtection: 'The IP address protection',
  countryProtection: 'The country protection',
};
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
  /** "Block", "Allow", "Count", "Captcha" or "Challenge"; null for a rule group that acts. */
  action: string | null;
  /** "AWS/<group name>" for a managed rule group. */
  managedRuleGroup: string | null;
  /** The switch whose rule has this name; null for a rule that somebody else added. */
  protection: FirewallSwitch | null;
  /** A switch's rule that somebody changed in AWS WAF, so it no longer stands for the switch. */
  isChanged: boolean;
  /** Changes with the statement and the action of the rule. */
  fingerprint: string;
}

export interface KeptWebAclDto {
  name: string;
  rules: FirewallRuleDto[];
  isUsedByOtherApps: boolean;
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
  /** The app's own web ACL while the app doesn't use it. "Create new" takes it again. */
  keptWebAcl: KeptWebAclDto | null;
}

export interface SavedFirewallDto {
  firewall: FirewallDto;
  /** The names of the app's IP sets that it no longer needs and other rules still use. */
  keptIpSets: string[];
}

/**
 * Add firewall: "Create new" with the switches, or "Use existing WAF configuration". A switch that
 * is left out keeps its rules, and is off in a new web ACL.
 */
export type FirewallInput = (
  ({ source: 'NEW' } & Partial<FirewallSettings>) | { source: 'EXISTING'; webAclArn: string }
) & {
  /** What the page was opened with. A save is refused when the part that it replaces changed. */
  loaded?: {
    webAclArn: string | null;
    settings: FirewallSettings;
    /** The fingerprints of the switches' rules by rule name. */
    ownRules?: Record<string, string>;
  };
};

interface WafResourceId {
  name: string;
  id: string;
  scope: Scope;
}

/** The web ACL Playground creates for an app; only this one is ever changed or deleted. */
export function firewallWebAclName(appId: string): string {
  return `${OWN_NAME_PREFIX}${appId}`;
}

/** The IP sets of an app are named after its web ACL. */
function ipSetName(webAclName: string, version: IPAddressVersion): string {
  return `${webAclName}-${version.toLowerCase()}`;
}

/** arn:aws:wafv2:<region>:<account>:global/webacl/<name>/<id> (regional ones say "regional"). */
function parseWafArn(arn: string): WafResourceId | null {
  const resource = arn.split(':').slice(ARN_RESOURCE_INDEX).join(':');
  const [scopePart, , name, id] = resource.split('/');
  if (!name || !id) return null;
  return { name, id, scope: scopePart === 'global' ? 'CLOUDFRONT' : 'REGIONAL' };
}

/**
 * Tells the app's own IP sets. The web ACL of another app has those of that app, which are just as
 * much Playground's.
 */
function ownIpSetsIn(webAclName: string | undefined, appId: string): IsOwnIpSet {
  const owners = [firewallWebAclName(appId)];
  if (webAclName?.startsWith(OWN_NAME_PREFIX)) owners.push(webAclName);
  const names = new Set(
    owners.flatMap((owner) => IP_ADDRESS_VERSIONS.map((version) => ipSetName(owner, version))),
  );
  return (arn) => names.has(parseWafArn(arn)?.name ?? '');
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
    const name = ipSetName(firewallWebAclName(appId), version);
    const ipSet = ipSets.find((candidate) => candidate.Name === name);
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

async function readSettings(
  client: WAFV2Client,
  rules: Rule[],
  isOwnIpSet: IsOwnIpSet,
): Promise<FirewallSettings> {
  const { ipProtection, ...switches } = parseFirewallRules(rules, isOwnIpSet);
  return {
    ...switches,
    ipProtection: ipProtection
      ? {
          action: ipProtection.action,
          addresses: await readIpAddresses(client, ipProtection.ipSetArns),
        }
      : null,
  };
}

function toFirewallRuleDto(rule: Rule, isOwnIpSet: IsOwnIpSet): FirewallRuleDto {
  const group = rule.Statement?.ManagedRuleGroupStatement;
  return {
    name: rule.Name ?? '',
    priority: rule.Priority ?? 0,
    action: isCountOnly(rule) ? 'Count' : (Object.keys(rule.Action ?? {})[0] ?? null),
    managedRuleGroup: group ? `${group.VendorName}/${group.Name}` : null,
    protection: switchOfRule(rule),
    isChanged: switchOfRule(rule) !== null && !isPlaygroundRule(rule, isOwnIpSet),
    fingerprint: ruleFingerprint(rule),
  };
}

async function getAppRecord(context: AmplifyContext, appId: string): Promise<Partial<App>> {
  const { app } = await context.amplify().send(new GetAppCommand({ appId }));
  return app ?? {};
}

async function isUsedByApps(client: WAFV2Client, webAcl: WebACLSummary): Promise<boolean> {
  const { ResourceArns: users = [] } = await client.send(
    new ListResourcesForWebACLCommand({ WebACLArn: webAcl.ARN, ResourceType: 'AMPLIFY' }),
  );
  return users.length > 0;
}

/** The app's own web ACL, for an app that uses none or another one. */
async function readKeptWebAcl(client: WAFV2Client, appId: string): Promise<KeptWebAclDto | null> {
  const kept = await findOwnWebAcl(client, appId);
  if (!kept) return null;
  const { WebACL: webAcl } = await client.send(
    new GetWebACLCommand({ Name: kept.Name, Id: kept.Id, Scope: SCOPE }),
  );
  const isOwnIpSet = ownIpSetsIn(kept.Name, appId);
  return {
    name: kept.Name ?? '',
    rules: (webAcl?.Rules ?? []).map((rule) => toFirewallRuleDto(rule, isOwnIpSet)),
    isUsedByOtherApps: await isUsedByApps(client, kept),
  };
}

export async function getFirewall(context: AmplifyContext, appId: string): Promise<FirewallDto> {
  const wafConfiguration = (await getAppRecord(context, appId)).wafConfiguration;
  const status = {
    wafStatus: wafConfiguration?.wafStatus ?? null,
    statusReason: wafConfiguration?.statusReason ?? null,
  };
  const webAclArn = wafConfiguration?.webAclArn;
  const webAclId = webAclArn ? parseWafArn(webAclArn) : null;
  const client = context.wafv2();
  if (!webAclArn || !webAclId) {
    return {
      webAcl: null,
      ...status,
      settings: NO_SETTINGS,
      rules: [],
      keptWebAcl: await readKeptWebAcl(client, appId),
    };
  }

  const { WebACL: webAcl } = await client.send(
    new GetWebACLCommand({ Name: webAclId.name, Id: webAclId.id, Scope: webAclId.scope }),
  );
  const rules = webAcl?.Rules ?? [];
  const isOwnIpSet = ownIpSetsIn(webAclId.name, appId);
  const managedByPlayground = webAclId.name === firewallWebAclName(appId);
  return {
    webAcl: { name: webAclId.name, id: webAclId.id, arn: webAclArn, managedByPlayground },
    ...status,
    settings: await readSettings(client, rules, isOwnIpSet),
    rules: rules.map((rule) => toFirewallRuleDto(rule, isOwnIpSet)),
    keptWebAcl: managedByPlayground ? null : await readKeptWebAcl(client, appId),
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

/** Replaces the addresses of an IP set and answers the old ones. */
async function updateIpSet(
  client: WAFV2Client,
  ipSet: IPSetSummary,
  addresses: string[],
): Promise<string[]> {
  const id = { Name: ipSet.Name, Id: ipSet.Id, Scope: SCOPE };
  const { IPSet: current, LockToken } = await client.send(new GetIPSetCommand(id));
  await client.send(
    new UpdateIPSetCommand({
      ...id,
      // Replaced with the addresses, so it has to go along
      Description: current?.Description || undefined,
      Addresses: addresses,
      LockToken,
    }),
  );
  return current?.Addresses ?? [];
}

/** Puts the addresses into the app's own IP sets and answers the ARNs of the sets in use. */
async function saveIpSets(
  client: WAFV2Client,
  appId: string,
  ipProtection: IpProtection,
  onFailure: OnFailure,
): Promise<string[]> {
  const existing = await listOwnIpSets(client, appId);
  const addressesByVersion = splitAddresses(ipProtection.addresses);
  const inUse: string[] = [];
  for (const version of IP_ADDRESS_VERSIONS) {
    const addresses = version === 'IPV4' ? addressesByVersion.ipv4 : addressesByVersion.ipv6;
    if (addresses.length === 0) continue;
    const ipSet = existing.get(version);
    if (ipSet?.ARN) {
      const oldAddresses = await updateIpSet(client, ipSet, addresses);
      onFailure(() => updateIpSet(client, ipSet, oldAddresses));
      inUse.push(ipSet.ARN);
      continue;
    }
    const { Summary: created } = await client.send(
      new CreateIPSetCommand({
        Name: ipSetName(firewallWebAclName(appId), version),
        Scope: SCOPE,
        IPAddressVersion: version,
        Addresses: addresses,
      }),
    );
    if (created) onFailure(() => deleteIpSets(client, [created]));
    inUse.push(created?.ARN ?? '');
  }
  return inUse;
}

/**
 * Deletes the app's own IP sets that its IP protection no longer uses, and answers the names of
 * those that stay for other rules.
 */
async function deleteUnusedIpSets(
  client: WAFV2Client,
  appId: string,
  rules: Rule[],
  usedArns: string[],
): Promise<string[]> {
  // A rule that somebody added can name an IP set anywhere in its statement
  const ruleText = JSON.stringify(rules);
  const kept: string[] = [];
  const deletable: IPSetSummary[] = [];
  for (const ipSet of (await listOwnIpSets(client, appId)).values()) {
    if (!ipSet.ARN || usedArns.includes(ipSet.ARN)) continue;
    if (ruleText.includes(ipSet.ARN)) kept.push(ipSet.Name ?? '');
    else deletable.push(ipSet);
  }
  return [...kept, ...(await deleteIpSets(client, deletable))];
}

/** Answers the names of the IP sets that stay, because rules of another web ACL use them. */
async function deleteIpSets(client: WAFV2Client, ipSets: IPSetSummary[]): Promise<string[]> {
  const kept: string[] = [];
  for (const ipSet of ipSets) {
    const { LockToken } = await client.send(
      new GetIPSetCommand({ Name: ipSet.Name, Id: ipSet.Id, Scope: SCOPE }),
    );
    try {
      await client.send(
        new DeleteIPSetCommand({ Name: ipSet.Name, Id: ipSet.Id, Scope: SCOPE, LockToken }),
      );
    } catch (error) {
      if (!(error instanceof WAFAssociatedItemException)) throw error;
      kept.push(ipSet.Name ?? '');
    }
  }
  return kept;
}

/**
 * Deletes the app's own web ACL and IP sets, unless another app still uses the web ACL or
 * somebody added a rule to it or changed one in it. Answers the names of the IP sets that stay
 * without the web ACL.
 */
async function deleteOwnWebAcl(
  client: WAFV2Client,
  appId: string,
  webAcl: WebACLSummary,
): Promise<string[]> {
  if (await isUsedByApps(client, webAcl)) return [];
  const { WebACL: stored, LockToken } = await client.send(
    new GetWebACLCommand({ Name: webAcl.Name, Id: webAcl.Id, Scope: SCOPE }),
  );
  const isOwnIpSet = ownIpSetsIn(webAcl.Name, appId);
  if (!(stored?.Rules ?? []).every((rule) => isPlaygroundRule(rule, isOwnIpSet))) return [];
  await client.send(
    new DeleteWebACLCommand({ Name: webAcl.Name, Id: webAcl.Id, Scope: SCOPE, LockToken }),
  );
  // An IP set can go only once no web ACL references it
  return deleteIpSets(client, [...(await listOwnIpSets(client, appId)).values()]);
}

async function createOwnWebAcl(
  client: WAFV2Client,
  appId: string,
  rules: Rule[],
  onFailure: OnFailure,
): Promise<string> {
  const name = firewallWebAclName(appId);
  const { Summary: created } = await client.send(
    new CreateWebACLCommand({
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
    }),
  );
  if (created) onFailure(() => deleteOwnWebAcl(client, appId, created));
  return created?.ARN ?? '';
}

/**
 * UpdateWebACL replaces the whole web ACL, so everything but the rules goes back as it was read:
 * its default action, custom responses and every setting that Playground does not show.
 */
async function updateWebAclRules(
  client: WAFV2Client,
  webAcl: WebACL,
  rules: Rule[],
  lockToken: string | undefined,
): Promise<string | undefined> {
  const settings = Object.fromEntries(
    Object.entries(webAcl).filter(([field]) => !READ_ONLY_WEB_ACL_FIELDS.has(field)),
  ) as Omit<UpdateWebACLCommandInput, 'Scope' | 'LockToken'>;
  const { NextLockToken } = await client.send(
    new UpdateWebACLCommand({
      ...settings,
      // WAF answers an empty description and refuses to take one
      Description: webAcl.Description || undefined,
      Scope: SCOPE,
      Rules: rules,
      LockToken: lockToken,
    }),
  );
  return NextLockToken;
}

/** A list in any order, as WAF does not keep the one of an IP set. */
function sorted(setting: FirewallSettings[FirewallSwitch]) {
  if (typeof setting === 'boolean' || !setting) return setting;
  return Object.fromEntries(
    Object.entries(setting).map(([field, value]) => [
      field,
      Array.isArray(value) ? [...value].sort() : value,
    ]),
  );
}

/**
 * Each switch is replaced as a whole: its rule with statement and action, and the addresses of its
 * IP sets. A change of the rules that somebody else added is no conflict, they stay as they are.
 */
function assertLoadedProtections(
  input: Extract<FirewallInput, { source: 'NEW' }>,
  rules: Rule[],
  current: FirewallSettings,
): void {
  if (!input.loaded) return;
  const { settings, ownRules } = input.loaded;
  const fingerprints = Object.fromEntries(
    rules.map((rule) => [rule.Name ?? '', ruleFingerprint(rule)]),
  );
  for (const name of FIREWALL_SWITCHES) {
    if (input[name] === undefined) continue;
    const label = PROTECTION_LABELS[name];
    assertLoadedState(label, sorted(settings[name]), sorted(current[name]));
    assertLoadedState(
      label,
      ownRules && switchFingerprints(name, ownRules),
      switchFingerprints(name, fingerprints),
    );
  }
}

/**
 * Saves the switches in the app's own web ACL, which it creates first when there is none. Answers
 * the names of the IP sets that it no longer needs and that stay for other rules.
 */
async function saveOwnFirewall(
  client: WAFV2Client,
  { appId, appArn, isAssociated }: { appId: string; appArn: string; isAssociated: boolean },
  ownWebAcl: WebACLSummary | undefined,
  input: Extract<FirewallInput, { source: 'NEW' }>,
): Promise<string[]> {
  const { WebACL: stored, LockToken } = ownWebAcl
    ? await client.send(
        new GetWebACLCommand({ Name: ownWebAcl.Name, Id: ownWebAcl.Id, Scope: SCOPE }),
      )
    : {};
  const storedRules = stored?.Rules ?? [];
  const isOwnIpSet = ownIpSetsIn(ownWebAcl?.Name, appId);
  if (isAssociated) {
    const settings = await readSettings(client, storedRules, isOwnIpSet);
    assertLoadedProtections(input, storedRules, settings);
  }

  const { rules, usedArns } = await withRollback(async (onFailure) => {
    const ipSetArns = input.ipProtection
      ? await saveIpSets(client, appId, input.ipProtection, onFailure)
      : [];
    const newRules = editFirewallRules(storedRules, input, ipSetArns, isOwnIpSet);
    let webAclArn = stored?.ARN;
    if (stored) {
      const nextLockToken = await updateWebAclRules(client, stored, newRules, LockToken);
      onFailure(() => updateWebAclRules(client, stored, storedRules, nextLockToken));
    } else {
      webAclArn = await createOwnWebAcl(client, appId, newRules, onFailure);
    }
    if (!isAssociated) {
      await client.send(new AssociateWebACLCommand({ WebACLArn: webAclArn, ResourceArn: appArn }));
    }
    return { rules: newRules, usedArns: ipSetArns };
  });
  if (input.ipProtection === undefined) return [];
  return afterFinalStep(
    'The firewall was saved, but an IP set that it no longer uses could not be deleted.',
    () => deleteUnusedIpSets(client, appId, rules, usedArns),
  );
}

/**
 * Saves Add firewall (and its edit). "Create new" creates the app's own web ACL and IP sets, or
 * changes the edited switches in them; "existing" associates the chosen web ACL and drops the
 * app's own. Associating another web ACL replaces the app's current one.
 */
export async function applyFirewall(
  context: AmplifyContext,
  appId: string,
  input: FirewallInput,
): Promise<SavedFirewallDto> {
  const app = await getAppRecord(context, appId);
  const appArn = app.appArn ?? '';
  const currentWebAclArn = app.wafConfiguration?.webAclArn ?? null;
  assertLoadedState('The web ACL of this app', input.loaded?.webAclArn, currentWebAclArn);
  const client = context.wafv2();
  const ownWebAcl = await findOwnWebAcl(client, appId);

  if (input.source === 'NEW') {
    const isAssociated = ownWebAcl !== undefined && ownWebAcl.ARN === currentWebAclArn;
    const target = { appId, appArn, isAssociated };
    const keptIpSets = await saveOwnFirewall(client, target, ownWebAcl, input);
    return { firewall: await getFirewall(context, appId), keptIpSets };
  }
  if (currentWebAclArn !== input.webAclArn) {
    await client.send(
      new AssociateWebACLCommand({ WebACLArn: input.webAclArn, ResourceArn: appArn }),
    );
  }
  const keptIpSets =
    ownWebAcl && ownWebAcl.ARN !== input.webAclArn
      ? await afterFinalStep(
          'The app uses the chosen web ACL now, but its earlier one could not be deleted.',
          () => deleteOwnWebAcl(client, appId, ownWebAcl),
        )
      : [];
  return { firewall: await getFirewall(context, appId), keptIpSets };
}

/**
 * "Remove firewall": disassociates the web ACL and deletes the one Playground created. Answers the
 * names of the IP sets that stay, because other rules still use them.
 */
export async function removeFirewall(context: AmplifyContext, appId: string): Promise<string[]> {
  const app = await getAppRecord(context, appId);
  const client = context.wafv2();
  if (app.wafConfiguration?.webAclArn) {
    await client.send(new DisassociateWebACLCommand({ ResourceArn: app.appArn }));
  }
  return afterFinalStep(
    'The app no longer has a firewall, but its web ACL and IP sets could not be deleted.',
    async () => {
      const ownWebAcl = await findOwnWebAcl(client, appId);
      return ownWebAcl ? deleteOwnWebAcl(client, appId, ownWebAcl) : [];
    },
  );
}
