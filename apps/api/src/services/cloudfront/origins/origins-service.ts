import type {
  CloudFrontClient,
  DistributionConfig,
  Origin,
  OriginGroup,
} from '@aws-sdk/client-cloudfront';
import { conflictError, missingPartError } from '../cloudfront-errors.js';
import { saveDistribution } from '../distributions/distribution-store.js';
import { mergeChanges, toItemList } from '../merge-changes.js';
import {
  applyOrigin,
  applyOriginGroup,
  newOrigin,
  type OriginGroupSettings,
  type OriginSettings,
  toOrigin,
  toOriginGroup,
} from './origin-settings.js';

export type OriginEdit = OriginSettings & { loaded?: OriginSettings };
export type OriginGroupEdit = OriginGroupSettings & { loaded?: OriginGroupSettings };

const DEFAULT_BEHAVIOR_NAME = 'Default (*)';

/** The behaviors and origin groups that send requests to this origin or origin group. */
function usersOf(config: DistributionConfig, targetId: string): string[] {
  const groups = (config.OriginGroups?.Items ?? []).filter((group) =>
    group.Members?.Items?.some((member) => member.OriginId === targetId),
  );
  const behaviors = (config.CacheBehaviors?.Items ?? []).filter(
    (behavior) => behavior.TargetOriginId === targetId,
  );
  const isDefault = config.DefaultCacheBehavior?.TargetOriginId === targetId;
  return [
    ...groups.map((group) => `the origin group ${group.Id}`),
    ...behaviors.map((behavior) => `the behavior ${behavior.PathPattern}`),
    ...(isDefault ? [`the behavior ${DEFAULT_BEHAVIOR_NAME}`] : []),
  ];
}

/** CloudFront says only that some behavior has no origin, so this names what still uses it. */
function assertUnused(config: DistributionConfig, targetId: string, kind: string): void {
  const users = usersOf(config, targetId);
  if (users.length > 0) {
    throw conflictError(
      `The ${kind} ${targetId} can't be deleted, because it is used by ${users.join(', ')}.`,
    );
  }
}

function assertNewId(config: DistributionConfig, id: string): void {
  // Behaviors name origins and origin groups by the same kind of ID
  const taken = [...(config.Origins?.Items ?? []), ...(config.OriginGroups?.Items ?? [])];
  if (taken.some((item) => item.Id === id)) {
    throw conflictError(`The distribution already has an origin or an origin group named ${id}.`);
  }
}

function withOrigins(config: DistributionConfig, origins: Origin[]): DistributionConfig {
  return { ...config, Origins: { Quantity: origins.length, Items: origins } };
}

function withGroups(config: DistributionConfig, groups: OriginGroup[]): DistributionConfig {
  return { ...config, OriginGroups: toItemList(groups) };
}

/** The settings of a custom origin that say how CloudFront connects to it. */
const CONNECTION_FIELDS = [
  'domainName',
  'kind',
  'protocolPolicy',
  'httpPort',
  'httpsPort',
  'originAccessControlId',
  'originAccessIdentity',
] as const satisfies readonly (keyof OriginSettings)[];

export function createOriginsService(getClient: () => CloudFrontClient) {
  async function addOrigin(distributionId: string, settings: OriginSettings): Promise<void> {
    await saveDistribution(getClient, distributionId, (config) => {
      assertNewId(config, settings.id);
      return withOrigins(config, [...(config.Origins?.Items ?? []), newOrigin(settings)]);
    });
  }

  async function updateOrigin(
    distributionId: string,
    { loaded, ...edited }: OriginEdit,
  ): Promise<void> {
    await saveDistribution(getClient, distributionId, (config) => {
      const origins = config.Origins?.Items ?? [];
      const index = origins.findIndex((origin) => origin.Id === edited.id);
      const stored = origins[index];
      if (!stored) throw missingPartError(`The origin ${edited.id} does not exist.`);
      const merged = mergeChanges(
        `The origin ${edited.id}`,
        { current: toOrigin(stored), edited, loaded },
        {
          groups: [
            [...CONNECTION_FIELDS],
            // The maximum for a response can't be below the time for its first byte
            ['responseTimeout', 'responseCompletionTimeout'],
          ],
        },
      );
      return withOrigins(config, origins.with(index, applyOrigin(stored, merged)));
    });
  }

  async function deleteOrigin(distributionId: string, originId: string): Promise<void> {
    await saveDistribution(getClient, distributionId, (config) => {
      assertUnused(config, originId, 'origin');
      return withOrigins(
        config,
        (config.Origins?.Items ?? []).filter((origin) => origin.Id !== originId),
      );
    });
  }

  async function addOriginGroup(distributionId: string, group: OriginGroupSettings) {
    await saveDistribution(getClient, distributionId, (config) => {
      assertNewId(config, group.id);
      const empty = { Id: group.id } as OriginGroup;
      return withGroups(config, [
        ...(config.OriginGroups?.Items ?? []),
        applyOriginGroup(empty, group),
      ]);
    });
  }

  async function updateOriginGroup(
    distributionId: string,
    { loaded, ...edited }: OriginGroupEdit,
  ): Promise<void> {
    await saveDistribution(getClient, distributionId, (config) => {
      const groups = config.OriginGroups?.Items ?? [];
      const index = groups.findIndex((group) => group.Id === edited.id);
      const stored = groups[index];
      if (!stored) throw missingPartError(`The origin group ${edited.id} does not exist.`);
      const merged = mergeChanges(`The origin group ${edited.id}`, {
        current: toOriginGroup(stored),
        edited,
        loaded,
      });
      return withGroups(config, groups.with(index, applyOriginGroup(stored, merged)));
    });
  }

  async function deleteOriginGroup(distributionId: string, groupId: string): Promise<void> {
    await saveDistribution(getClient, distributionId, (config) => {
      assertUnused(config, groupId, 'origin group');
      return withGroups(
        config,
        (config.OriginGroups?.Items ?? []).filter((group) => group.Id !== groupId),
      );
    });
  }

  return {
    addOrigin,
    updateOrigin,
    deleteOrigin,
    addOriginGroup,
    updateOriginGroup,
    deleteOriginGroup,
  };
}

export type OriginsService = ReturnType<typeof createOriginsService>;
