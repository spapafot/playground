import { isDeepStrictEqual } from 'node:util';
import type { Target } from '@aws-sdk/client-eventbridge';
import { mergeTarget } from '../targets/merge-target.js';
import {
  type RuleTargetInput,
  type RuleTargetWithId,
  toRuleTarget,
  toSdkTarget,
} from './rule-target.js';

const TARGET_ID_PREFIX = 'Target';

export interface TargetChanges {
  toPut: Target[];
  toRemove: string[];
}

/** Keeps the IDs the caller sent and numbers the others Target1, Target2, ... without clashes. */
export function assignTargetIds(
  targets: RuleTargetInput[],
  reservedIds: Iterable<string> = [],
): RuleTargetWithId[] {
  const usedIds = new Set<string>(reservedIds);
  for (const target of targets) {
    if (target.id) usedIds.add(target.id);
  }

  let nextNumber = 1;
  return targets.map((target) => {
    if (target.id) return { ...target, id: target.id };
    while (usedIds.has(`${TARGET_ID_PREFIX}${nextNumber}`)) nextNumber += 1;
    const id = `${TARGET_ID_PREFIX}${nextNumber}`;
    usedIds.add(id);
    return { ...target, id };
  });
}

/** Works out which targets PutTargets must write and which IDs RemoveTargets must drop. */
export function diffTargets(current: Target[], desired: RuleTargetInput[]): TargetChanges {
  const currentById = new Map(current.map((target) => [target.Id ?? '', target]));
  // New targets must not take the ID of a target that is about to be removed
  const withIds = assignTargetIds(desired, currentById.keys());
  const desiredIds = new Set(withIds.map((target) => target.id));

  return {
    toPut: withIds.flatMap((target) => {
      const existing = currentById.get(target.id);
      const changed = mergeTarget(existing, toSdkTarget(target));
      const isSame = existing && isDeepStrictEqual(toRuleTarget(existing), toRuleTarget(changed));
      return isSame ? [] : [changed];
    }),
    toRemove: [...currentById.keys()].filter((id) => !desiredIds.has(id)),
  };
}
