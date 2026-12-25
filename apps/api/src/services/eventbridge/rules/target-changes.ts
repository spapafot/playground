import { isDeepStrictEqual } from 'node:util';
import type { Target } from '@aws-sdk/client-eventbridge';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { isSameContent } from '../../shared/merge-edit.js';
import { mergeTarget } from '../targets/merge-target.js';
import {
  type RuleTargetInput,
  type RuleTargetWithId,
  toRuleTarget,
  toSdkTarget,
  toTargetSettings,
} from './rule-target.js';

const TARGET_ID_PREFIX = 'Target';
/** EventBridge takes no more targets for one rule. */
export const MAX_TARGETS = 5;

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

/** Two targets count as the same when only the defaults of one of them are left out. */
function isSameTarget(
  first: RuleTargetWithId | undefined,
  second: RuleTargetWithId | undefined,
): boolean {
  const [firstStored, secondStored] = [first, second].map(
    (target) => target && toRuleTarget(toSdkTarget(target)),
  );
  return isSameContent(firstStored, secondStored);
}

/** What happened elsewhere to a target that the user changed too. */
function conflictError(opened: RuleTargetWithId, now: RuleTargetWithId | undefined): Error {
  const subject = `The target ${opened.arn}`;
  if (!now) return changedSinceOpenedError(subject, 'was removed');
  return changedSinceOpenedError(subject, now.arn === opened.arn ? 'changed' : 'was replaced');
}

/**
 * The targets to end up with: what the user changed since `loaded`, on top of the current ones.
 * The role, the input, the parameters, the retry policy and the dead-letter queue belong to the
 * resource that they were set for, so a target is saved as the form shows it or not at all: a
 * save is refused when somebody else changed, replaced or removed the same target. So is one that
 * makes more targets than a rule takes together with those that were added elsewhere.
 */
function applyTargetEdits(
  current: Target[],
  edited: RuleTargetInput[],
  loaded: RuleTargetWithId[],
): RuleTargetInput[] {
  const loadedById = new Map(loaded.map((target) => [target.id, target]));
  const currentById = new Map(
    current.map(toTargetSettings).map((target) => [target.id, target] as const),
  );
  const editedById = new Map(
    edited.flatMap((target) => (target.id ? [[target.id, { ...target, id: target.id }]] : [])),
  );

  const changedIds = new Set<string>();
  for (const [id, opened] of loadedById) {
    const [now, wanted] = [currentById.get(id), editedById.get(id)];
    if (isSameTarget(wanted, opened)) continue;
    changedIds.add(id);
    if (!isSameTarget(now, opened) && !isSameTarget(now, wanted)) {
      throw conflictError(opened, now);
    }
  }

  const kept = [...currentById].flatMap(([id, target]) => {
    if (!changedIds.has(id)) return [target];
    return editedById.get(id) ?? [];
  });
  const added = edited.flatMap((target) => {
    if (target.id === undefined) return [target];
    if (loadedById.has(target.id)) return [];
    // Somebody else's target can have the ID by now
    return [currentById.has(target.id) ? { ...target, id: undefined } : target];
  });
  const targets = [...kept, ...added];
  if (targets.length > Math.max(MAX_TARGETS, edited.length)) {
    throw changedSinceOpenedError('The targets of the rule');
  }
  return targets;
}

/**
 * Works out which targets PutTargets must write and which IDs RemoveTargets must drop. Without
 * `loaded`, the desired targets replace the current ones.
 */
export function diffTargets(
  current: Target[],
  edited: RuleTargetInput[],
  loaded?: RuleTargetWithId[],
): TargetChanges {
  const desired = loaded ? applyTargetEdits(current, edited, loaded) : edited;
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
