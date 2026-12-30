import type { CacheBehavior, CloudFrontClient } from '@aws-sdk/client-cloudfront';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { conflictError, missingPartError } from '../cloudfront-errors.js';
import { saveDistribution } from '../distributions/distribution-store.js';
import { mergeChanges, toItemList } from '../merge-changes.js';
import {
  applyBehavior,
  type BehaviorSettings,
  newBehavior,
  toBehavior,
} from './behavior-settings.js';

export interface BehaviorEdit extends BehaviorSettings {
  /** What the behavior was opened with. Its path pattern names the behavior to change. */
  loaded: BehaviorSettings;
}

/** All path patterns but the default one, in their new order and in the one of the page. */
export interface BehaviorOrder {
  pathPatterns: string[];
  loaded: string[];
}

const CACHE_FIELDS = [
  'cachePolicyId',
  'originRequestPolicyId',
  'legacyCache',
] as const satisfies readonly (keyof BehaviorSettings)[];

/**
 * Fields that depend on each other: a viewer event excludes the other kind of function, and
 * nobody needs a signature when both ways to trust one are off.
 */
const FIELD_GROUPS: (keyof BehaviorSettings)[][] = [
  [...CACHE_FIELDS],
  ['allowedMethods', 'cachedMethods'],
  ['viewerRequestFunction', 'viewerResponseFunction'],
  ['trustedKeyGroupIds', 'trustedSigners'],
];

function patternsOf(behaviors: readonly CacheBehavior[]): string[] {
  return behaviors.map((behavior) => behavior.PathPattern ?? '');
}

/** The emulator takes the same pattern twice. The second one would never get a request. */
function assertNewPattern(behaviors: readonly CacheBehavior[], pathPattern: string): void {
  if (patternsOf(behaviors).includes(pathPattern)) {
    throw conflictError(
      `The distribution already has a behavior with the path pattern ${pathPattern}.`,
    );
  }
}

export function createBehaviorsService(getClient: () => CloudFrontClient) {
  async function saveBehaviors(
    distributionId: string,
    change: (behaviors: CacheBehavior[]) => CacheBehavior[],
  ): Promise<void> {
    await saveDistribution(getClient, distributionId, (config) => ({
      ...config,
      CacheBehaviors: toItemList(change(config.CacheBehaviors?.Items ?? [])),
    }));
  }

  /** A new behavior goes before the default one, after all others. */
  async function addBehavior(
    distributionId: string,
    settings: BehaviorSettings & { pathPattern: string },
  ): Promise<void> {
    await saveBehaviors(distributionId, (behaviors) => {
      assertNewPattern(behaviors, settings.pathPattern);
      return [...behaviors, newBehavior(settings)];
    });
  }

  async function updateDefaultBehavior(
    distributionId: string,
    { loaded, ...edited }: BehaviorEdit,
  ): Promise<void> {
    await saveDistribution(getClient, distributionId, (config) => {
      const stored = config.DefaultCacheBehavior;
      if (!stored) throw missingPartError('The default behavior does not exist.');
      const merged = mergeChanges(
        'The default behavior',
        { current: toBehavior(stored), edited, loaded },
        { groups: FIELD_GROUPS },
      );
      return { ...config, DefaultCacheBehavior: applyBehavior(stored, merged) };
    });
  }

  async function updateBehavior(distributionId: string, edit: BehaviorEdit): Promise<void> {
    const { loaded, ...edited } = edit;
    const pattern = loaded.pathPattern;
    if (pattern === null) return updateDefaultBehavior(distributionId, edit);
    await saveBehaviors(distributionId, (behaviors) => {
      const index = patternsOf(behaviors).indexOf(pattern);
      const stored = behaviors[index];
      if (!stored) throw missingPartError(`The behavior ${pattern} does not exist.`);
      const merged = mergeChanges(
        `The behavior ${pattern}`,
        { current: toBehavior(stored), edited, loaded },
        { groups: FIELD_GROUPS },
      );
      if (merged.pathPattern && merged.pathPattern !== pattern) {
        assertNewPattern(behaviors, merged.pathPattern);
      }
      return behaviors.with(index, applyBehavior(stored, merged));
    });
  }

  async function deleteBehavior(distributionId: string, pathPattern: string): Promise<void> {
    await saveBehaviors(distributionId, (behaviors) => {
      const index = patternsOf(behaviors).indexOf(pathPattern);
      return index < 0 ? behaviors : behaviors.toSpliced(index, 1);
    });
  }

  async function reorderBehaviors(
    distributionId: string,
    { pathPatterns, loaded }: BehaviorOrder,
  ): Promise<void> {
    await saveBehaviors(distributionId, (behaviors) => {
      assertLoadedState('The order of the behaviors', loaded, patternsOf(behaviors));
      const remaining = [...behaviors];
      const ordered = pathPatterns.flatMap((pattern) => {
        const index = patternsOf(remaining).indexOf(pattern);
        return index < 0 ? [] : remaining.splice(index, 1);
      });
      return [...ordered, ...remaining];
    });
  }

  return { addBehavior, updateBehavior, deleteBehavior, reorderBehaviors };
}

export type BehaviorsService = ReturnType<typeof createBehaviorsService>;
