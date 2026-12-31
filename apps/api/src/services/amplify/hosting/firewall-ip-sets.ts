import {
  CreateIPSetCommand,
  DeleteIPSetCommand,
  GetIPSetCommand,
  GetRuleGroupCommand,
  GetWebACLCommand,
  ListIPSetsCommand,
  ListRuleGroupsCommand,
  UpdateIPSetCommand,
  WAFAssociatedItemException,
  type IPAddressVersion,
  type IPSetSummary,
  type Rule,
  type WAFV2Client,
} from '@aws-sdk/client-wafv2';
import type { OnFailure } from '../../shared/with-rollback.js';
import { listWebAclSummaries } from '../../waf/web-acls/list-web-acls.js';
import {
  type IpProtection,
  type IsOwnIpSet,
  splitAddresses,
  switchOfRule,
} from './firewall-rules.js';
import { collectPages, LIST_LIMIT, parseWafArn, SCOPE } from './waf-resources.js';

/** Before the app ID in the name of a web ACL that Playground makes. */
const OWN_NAME_PREFIX = 'amplify-';
const IP_ADDRESS_VERSIONS: readonly IPAddressVersion[] = ['IPV4', 'IPV6'];
/** After the name of the web ACL: "-ipv4", or "-ipv4-2" while other rules use the first one. */
const IP_SET_SUFFIX = /^-(ipv[46])(?:-\d+)?$/;
const SECOND = 2;

/** The web ACL Playground creates for an app; only this one is ever changed or deleted. */
export function firewallWebAclName(appId: string): string {
  return `${OWN_NAME_PREFIX}${appId}`;
}

/** The IP version of an IP set that Playground made for this web ACL, null for any other set. */
function versionOfOwnIpSet(webAclName: string, ipSetName: string): IPAddressVersion | null {
  if (!ipSetName.startsWith(webAclName)) return null;
  const suffix = IP_SET_SUFFIX.exec(ipSetName.slice(webAclName.length));
  return (suffix?.[1]?.toUpperCase() as IPAddressVersion | undefined) ?? null;
}

/**
 * Tells the app's own IP sets. The web ACL of another app has those of that app, which are just as
 * much Playground's.
 */
export function ownIpSetsIn(webAclName: string | undefined, appId: string): IsOwnIpSet {
  const owners = [firewallWebAclName(appId)];
  if (webAclName?.startsWith(OWN_NAME_PREFIX)) owners.push(webAclName);
  return (arn) => {
    const ipSetName = parseWafArn(arn)?.name ?? '';
    return owners.some((owner) => versionOfOwnIpSet(owner, ipSetName) !== null);
  };
}

export async function readIpAddresses(client: WAFV2Client, ipSetArns: string[]): Promise<string[]> {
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

async function listOwnIpSets(client: WAFV2Client, appId: string): Promise<IPSetSummary[]> {
  const ipSets = await collectPages(async (marker) => {
    const page = await client.send(
      new ListIPSetsCommand({ Scope: SCOPE, Limit: LIST_LIMIT, NextMarker: marker }),
    );
    return { items: page.IPSets ?? [], nextMarker: page.NextMarker };
  });
  const webAclName = firewallWebAclName(appId);
  return ipSets.filter(({ Name }) => versionOfOwnIpSet(webAclName, Name ?? '') !== null);
}

/** Every rule of the web ACLs and rule groups in WAF, but not the app's own IP protection. */
async function listOtherRules(client: WAFV2Client, appId: string): Promise<Rule[]> {
  const rules: Rule[] = [];
  for (const { Name, Id } of await listWebAclSummaries(client, SCOPE)) {
    const { WebACL } = await client.send(new GetWebACLCommand({ Name, Id, Scope: SCOPE }));
    const isOwn = Name === firewallWebAclName(appId);
    rules.push(
      ...(WebACL?.Rules ?? []).filter((rule) => !isOwn || switchOfRule(rule) !== 'ipProtection'),
    );
  }
  const ruleGroups = await collectPages(async (marker) => {
    const page = await client.send(
      new ListRuleGroupsCommand({ Scope: SCOPE, Limit: LIST_LIMIT, NextMarker: marker }),
    );
    return { items: page.RuleGroups ?? [], nextMarker: page.NextMarker };
  });
  for (const { Name, Id } of ruleGroups) {
    const { RuleGroup } = await client.send(new GetRuleGroupCommand({ Name, Id, Scope: SCOPE }));
    rules.push(...(RuleGroup?.Rules ?? []));
  }
  return rules;
}

/** Whether a rule names the IP set, which can be anywhere in its statement. */
function isNamedIn(rules: Rule[], ipSet: IPSetSummary): boolean {
  return ipSet.ARN !== undefined && JSON.stringify(rules).includes(ipSet.ARN);
}

/** "amplify-<app id>-ipv4", or with the first free number while that name is taken. */
function freeIpSetName(appId: string, version: IPAddressVersion, taken: IPSetSummary[]): string {
  const firstName = `${firewallWebAclName(appId)}-${version.toLowerCase()}`;
  const takenNames = new Set(taken.map(({ Name }) => Name));
  let name = firstName;
  for (let number = SECOND; takenNames.has(name); number += 1) name = `${firstName}-${number}`;
  return name;
}

function hasSameAddresses(left: readonly string[], right: readonly string[]): boolean {
  return [...left].sort().join() === [...right].sort().join();
}

async function readIpSet(client: WAFV2Client, { Name, Id }: IPSetSummary) {
  return client.send(new GetIPSetCommand({ Name, Id, Scope: SCOPE }));
}

/** Replaces the addresses of an IP set and answers the old ones. */
async function updateIpSet(
  client: WAFV2Client,
  ipSet: IPSetSummary,
  addresses: string[],
): Promise<string[]> {
  const { IPSet: current, LockToken } = await readIpSet(client, ipSet);
  await client.send(
    new UpdateIPSetCommand({
      Name: ipSet.Name,
      Id: ipSet.Id,
      Scope: SCOPE,
      // Replaced with the addresses, so it has to go along
      Description: current?.Description || undefined,
      Addresses: addresses,
      LockToken,
    }),
  );
  return current?.Addresses ?? [];
}

/**
 * Puts the addresses into IP sets of the app and answers the ARNs of these sets. An IP set that a
 * rule of somebody else uses keeps its addresses, because they decide what that rule blocks: the
 * new addresses then go into another set. `ownRules` are the rules of the app's web ACL.
 */
export async function saveIpSets(
  client: WAFV2Client,
  appId: string,
  ipProtection: IpProtection,
  ownRules: Rule[],
  onFailure: OnFailure,
): Promise<string[]> {
  const existing = await listOwnIpSets(client, appId);
  const otherRules = existing.length > 0 ? await listOtherRules(client, appId) : [];
  const ipRules = ownRules.filter((rule) => switchOfRule(rule) === 'ipProtection');
  const addressesByVersion = splitAddresses(ipProtection.addresses);
  const inUse: string[] = [];
  for (const version of IP_ADDRESS_VERSIONS) {
    const addresses = version === 'IPV4' ? addressesByVersion.ipv4 : addressesByVersion.ipv6;
    if (addresses.length === 0) continue;
    const ipSets = existing.filter(
      ({ Name }) => versionOfOwnIpSet(firewallWebAclName(appId), Name ?? '') === version,
    );
    const current = ipSets.find((ipSet) => isNamedIn(ipRules, ipSet));
    if (current?.ARN) {
      const { IPSet: stored } = await readIpSet(client, current);
      if (hasSameAddresses(stored?.Addresses ?? [], addresses)) {
        inUse.push(current.ARN);
        continue;
      }
    }
    const candidates = current ? [current, ...ipSets] : ipSets;
    const unshared = candidates.find((ipSet) => !isNamedIn(otherRules, ipSet));
    if (unshared?.ARN) {
      const oldAddresses = await updateIpSet(client, unshared, addresses);
      onFailure(() => updateIpSet(client, unshared, oldAddresses));
      inUse.push(unshared.ARN);
      continue;
    }
    const { Summary: created } = await client.send(
      new CreateIPSetCommand({
        Name: freeIpSetName(appId, version, ipSets),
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

/** Answers the names of the IP sets that stay, because rules of another web ACL use them. */
async function deleteIpSets(client: WAFV2Client, ipSets: IPSetSummary[]): Promise<string[]> {
  const kept: string[] = [];
  for (const ipSet of ipSets) {
    const { LockToken } = await readIpSet(client, ipSet);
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

/** Deletes the app's own IP sets, and answers the names of those that stay for other rules. */
export async function deleteOwnIpSets(client: WAFV2Client, appId: string): Promise<string[]> {
  return deleteIpSets(client, await listOwnIpSets(client, appId));
}

/**
 * Deletes the app's own IP sets that the rules of its web ACL no longer name. Answers the names of
 * those that its IP protection used before the save and that stay for other rules.
 */
export async function deleteUnusedIpSets(
  client: WAFV2Client,
  appId: string,
  { before, after, usedArns }: { before: Rule[]; after: Rule[]; usedArns: string[] },
): Promise<string[]> {
  const unused = (await listOwnIpSets(client, appId)).filter(
    ({ ARN }) => ARN !== undefined && !usedArns.includes(ARN),
  );
  const named = unused.filter((ipSet) => isNamedIn(after, ipSet)).map(({ Name }) => Name ?? '');
  const inUse = await deleteIpSets(
    client,
    unused.filter((ipSet) => !isNamedIn(after, ipSet)),
  );
  const stays = new Set([...named, ...inUse]);
  const ipRulesBefore = before.filter((rule) => switchOfRule(rule) === 'ipProtection');
  return unused
    .filter((ipSet) => stays.has(ipSet.Name ?? '') && isNamedIn(ipRulesBefore, ipSet))
    .map(({ Name }) => Name ?? '');
}
