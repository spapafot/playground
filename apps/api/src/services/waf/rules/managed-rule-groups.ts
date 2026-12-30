import {
  DescribeManagedRuleGroupCommand,
  ListAvailableManagedRuleGroupsCommand,
  ListAvailableManagedRuleGroupVersionsCommand,
  type Scope,
} from '@aws-sdk/client-wafv2';
import { readEach } from '../../shared/read-each.js';
import { type GetWafClient, listAllPages } from '../waf-common.js';

export interface ManagedRuleGroupDto {
  vendorName: string;
  name: string;
  description: string | null;
  isVersioned: boolean;
  /** Of the version that WAF uses by default. */
  capacity: number;
}

export interface ManagedRuleGroupKey {
  scope: Scope;
  vendorName: string;
  name: string;
  /** The default version without one. */
  version?: string;
}

export interface ManagedRuleGroupDetailDto {
  vendorName: string;
  name: string;
  capacity: number;
  rules: { name: string; action: string | null }[];
  labels: string[];
  /** Null for a group without versions. */
  defaultVersion: string | null;
  versions: string[];
}

export function createManagedRuleGroupsService(getClient: GetWafClient) {
  async function listVersions({ scope, vendorName, name }: ManagedRuleGroupKey) {
    let defaultVersion: string | null = null;
    const versions = await listAllPages(async (page) => {
      const answer = await getClient().send(
        new ListAvailableManagedRuleGroupVersionsCommand({
          Scope: scope,
          VendorName: vendorName,
          Name: name,
          ...page,
        }),
      );
      defaultVersion = answer.CurrentDefaultVersion ?? defaultVersion;
      return { items: answer.Versions, nextMarker: answer.NextMarker };
    });
    return { versions: versions.map(({ Name }) => Name ?? ''), defaultVersion };
  }

  const describe = ({ scope, vendorName, name, version }: ManagedRuleGroupKey) =>
    getClient().send(
      new DescribeManagedRuleGroupCommand({
        Scope: scope,
        VendorName: vendorName,
        Name: name,
        VersionName: version,
      }),
    );

  return {
    async listManagedRuleGroups(scope: Scope): Promise<ManagedRuleGroupDto[]> {
      const groups = await listAllPages(async (page) => {
        const answer = await getClient().send(
          new ListAvailableManagedRuleGroupsCommand({ Scope: scope, ...page }),
        );
        return { items: answer.ManagedRuleGroups, nextMarker: answer.NextMarker };
      });
      return readEach(groups, async (group) => {
        const [vendorName, name] = [group.VendorName ?? '', group.Name ?? ''];
        const { Capacity: capacity = 0 } = await describe({ scope, vendorName, name });
        return {
          vendorName,
          name,
          description: group.Description || null,
          isVersioned: group.VersioningSupported ?? false,
          capacity,
        };
      });
    },

    async getManagedRuleGroup(key: ManagedRuleGroupKey): Promise<ManagedRuleGroupDetailDto> {
      const [group, { versions, defaultVersion }] = await Promise.all([
        describe(key),
        listVersions(key),
      ]);
      return {
        vendorName: key.vendorName,
        name: key.name,
        capacity: group.Capacity ?? 0,
        rules: (group.Rules ?? []).map((rule) => ({
          name: rule.Name ?? '',
          action: Object.keys(rule.Action ?? {})[0] ?? null,
        })),
        labels: (group.AvailableLabels ?? []).map((label) => label.Name ?? ''),
        defaultVersion,
        versions,
      };
    },
  };
}

export type ManagedRuleGroupsService = ReturnType<typeof createManagedRuleGroupsService>;
