import type { CloudFrontClient, DistributionSummary } from '@aws-sdk/client-cloudfront';
import { listDistributionSummaries } from '../distributions/distribution-store.js';
import { mergeChanges } from '../merge-changes.js';
import { deleteWithETag, saveWithETag } from '../save-with-etag.js';
import { cachePolicyKind } from './cache-policy.js';
import { originRequestPolicyKind } from './origin-request-policy.js';
import type {
  PolicyAnswer,
  PolicyBase,
  PolicyConfig,
  PolicyKind,
  PolicyMember,
  StoredPolicy,
} from './policy-kind.js';
import { responseHeadersPolicyKind } from './response-headers-policy.js';

/** What a behavior needs to choose a policy. */
export interface PolicyOption {
  id: string;
  name: string;
  description: string | null;
  isManaged: boolean;
}

export interface PolicyOptions {
  cachePolicies: PolicyOption[];
  originRequestPolicies: PolicyOption[];
  responseHeadersPolicies: PolicyOption[];
}

export interface PolicySummary extends PolicyOption {
  /** ISO 8601. Null for a managed policy. */
  lastModifiedAt: string | null;
  distributionCount: number;
}

/** A distribution with the behaviors that use a policy. Null is the default behavior. */
export interface PolicyUse {
  distributionId: string;
  description: string | null;
  pathPatterns: (string | null)[];
}

export interface PolicyDetail<Settings> {
  id: string;
  isManaged: boolean;
  lastModifiedAt: string | null;
  settings: Settings;
  usedBy: PolicyUse[];
}

export type PolicyEdit<Settings> = Settings & { loaded?: Settings };

const MANAGED_TYPE = 'managed';

function patternsWithPolicy(
  distribution: DistributionSummary,
  member: PolicyMember,
  policyId: string,
): (string | null)[] {
  const ordered = (distribution.CacheBehaviors?.Items ?? [])
    .filter((behavior) => behavior[member] === policyId)
    .map((behavior) => behavior.PathPattern ?? '');
  const isDefault = distribution.DefaultCacheBehavior?.[member] === policyId;
  return [...ordered, ...(isDefault ? [null] : [])];
}

export function createPolicyService<Config extends PolicyConfig, Settings extends PolicyBase>(
  getClient: () => CloudFrontClient,
  kind: PolicyKind<Config, Settings>,
) {
  function toStored(answer: PolicyAnswer<Config>, isManaged: boolean): StoredPolicy<Config> {
    return {
      id: answer.Id ?? '',
      isManaged,
      // The managed policies have the first moment of 1970
      lastModifiedAt: isManaged ? null : (answer.LastModifiedTime?.toISOString() ?? null),
      config: answer.config ?? kind.emptyConfig,
    };
  }

  /** The SDK has no paginators for policies. */
  async function listStored(): Promise<StoredPolicy<Config>[]> {
    const policies: StoredPolicy<Config>[] = [];
    let marker: string | undefined;
    do {
      const page = await kind.listPage(getClient(), marker);
      policies.push(
        ...page.items.map(({ type, policy }) => toStored(policy, type === MANAGED_TYPE)),
      );
      marker = page.nextMarker || undefined;
    } while (marker);
    return policies;
  }

  async function listPolicyOptions(): Promise<PolicyOption[]> {
    return (await listStored()).map(({ id, isManaged, config }) => ({
      id,
      name: config.Name ?? '',
      description: config.Comment || null,
      isManaged,
    }));
  }

  async function listPolicies(): Promise<PolicySummary[]> {
    const [policies, distributions] = await Promise.all([
      listStored(),
      listDistributionSummaries(getClient()),
    ]);
    return policies.map(({ id, isManaged, lastModifiedAt, config }) => ({
      id,
      name: config.Name ?? '',
      description: config.Comment || null,
      isManaged,
      lastModifiedAt,
      distributionCount: distributions.filter(
        (distribution) => patternsWithPolicy(distribution, kind.member, id).length > 0,
      ).length,
    }));
  }

  async function readConfig(id: string) {
    const { policy, eTag } = await kind.read(getClient(), id);
    return { state: policy.config ?? kind.emptyConfig, eTag };
  }

  async function getPolicy(id: string): Promise<PolicyDetail<Settings>> {
    // First, so a missing one answers 404 before the lists are read
    const { policy } = await kind.read(getClient(), id);
    // Only the list says which policies are managed
    const [policies, distributions] = await Promise.all([
      listStored(),
      listDistributionSummaries(getClient()),
    ]);
    const isManaged = policies.some((stored) => stored.id === id && stored.isManaged);
    const stored = toStored(policy, isManaged);
    return {
      id,
      isManaged,
      lastModifiedAt: stored.lastModifiedAt,
      settings: kind.toSettings(stored.config),
      usedBy: distributions.flatMap((distribution) => {
        const pathPatterns = patternsWithPolicy(distribution, kind.member, id);
        return pathPatterns.length === 0
          ? []
          : [
              {
                distributionId: distribution.Id ?? '',
                description: distribution.Comment || null,
                pathPatterns,
              },
            ];
      }),
    };
  }

  async function createPolicy(settings: Settings): Promise<{ id: string }> {
    const id = await kind.create(getClient(), kind.applySettings(kind.emptyConfig, settings));
    return { id: id ?? '' };
  }

  async function updatePolicy(id: string, edit: PolicyEdit<Settings>): Promise<void> {
    const { loaded, ...rest } = edit;
    const edited = rest as unknown as Settings;
    await saveWithETag(
      {
        subject: `${kind.subject} ${id}`,
        read: () => readConfig(id),
        write: (config, eTag) => kind.update(getClient(), id, eTag, config),
      },
      (config) =>
        kind.applySettings(
          config,
          mergeChanges(
            kind.subject,
            { current: kind.toSettings(config), edited, loaded },
            { groups: kind.groups },
          ),
        ),
    );
  }

  async function deletePolicy(id: string): Promise<void> {
    await deleteWithETag(
      `${kind.subject} ${id}`,
      async () => (await readConfig(id)).eTag,
      (eTag) => kind.remove(getClient(), id, eTag),
    );
  }

  return { listPolicyOptions, listPolicies, getPolicy, createPolicy, updatePolicy, deletePolicy };
}

export type PolicyService<Settings extends PolicyBase> = ReturnType<
  typeof createPolicyService<PolicyConfig, Settings>
>;

export function createPoliciesService(getClient: () => CloudFrontClient) {
  const cache = createPolicyService(getClient, cachePolicyKind);
  const originRequest = createPolicyService(getClient, originRequestPolicyKind);
  const responseHeaders = createPolicyService(getClient, responseHeadersPolicyKind);

  async function listPolicyOptions(): Promise<PolicyOptions> {
    const [cachePolicies, originRequestPolicies, responseHeadersPolicies] = await Promise.all([
      cache.listPolicyOptions(),
      originRequest.listPolicyOptions(),
      responseHeaders.listPolicyOptions(),
    ]);
    return { cachePolicies, originRequestPolicies, responseHeadersPolicies };
  }

  return { cache, originRequest, responseHeaders, listPolicyOptions };
}
