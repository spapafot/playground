import { isDeepStrictEqual } from 'node:util';
import type { Target } from '@aws-sdk/client-eventbridge';
import { assertNotChangedByBoth, mergeEdit } from '../../shared/merge-edit.js';
import { mergeEcsTask } from '../targets/ecs-task.js';
import { mergeTarget } from '../targets/merge-target.js';
import {
  type RuleTargetInput,
  type RuleTargetWithId,
  type TargetHttp,
  toRuleTarget,
  toSdkTarget,
  toTargetSettings,
} from './rule-target.js';

const TARGET_ID_PREFIX = 'Target';
const NO_HTTP_PARAMETERS: TargetHttp = { pathParameters: [], headers: {}, queryStrings: {} };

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

/** Refused when the same part of the parameters changed on both sides, as each is saved whole. */
function mergeHttp(
  { arn, http: current = NO_HTTP_PARAMETERS }: RuleTargetInput,
  { http: edited = NO_HTTP_PARAMETERS }: RuleTargetInput,
  { http: loaded = NO_HTTP_PARAMETERS }: RuleTargetInput,
): TargetHttp {
  assertNotChangedByBoth(`The HTTP parameters of the target ${arn}`, { current, edited, loaded }, [
    'pathParameters',
    'headers',
    'queryStrings',
  ]);
  return mergeEdit(current, edited, loaded);
}

/**
 * The targets to end up with: what the user changed since `loaded`, on top of the current ones.
 * Refused when the input or the HTTP parameters of a target changed on both sides.
 * A target is the opened one when both its ID and its ARN are the same: an ID is given out again
 * once its target is gone, so another target can have it by now.
 */
function applyTargetEdits(
  current: Target[],
  edited: RuleTargetInput[],
  loaded: RuleTargetWithId[],
): RuleTargetInput[] {
  const loadedById = new Map(loaded.map((target) => [target.id, target]));
  const isOpened = ({ id, arn }: RuleTargetWithId) => loadedById.get(id)?.arn === arn;
  const currentTargets = current.map(toTargetSettings);
  const editedById = new Map(edited.map((target) => [target.id, target]));

  const kept = currentTargets.flatMap((target) => {
    const opened = loadedById.get(target.id);
    if (!opened || !isOpened(target)) return [target];
    const change = editedById.get(target.id);
    if (!change) return [];
    // The settings of another target don't fit the new one
    if (change.arn !== target.arn) return [change];
    assertNotChangedByBoth<RuleTargetInput>(
      `The input of the target ${target.arn}`,
      { current: target, edited: change, loaded: opened },
      ['input'],
    );
    return [
      {
        ...mergeEdit(target, change, opened),
        http: mergeHttp(target, change, opened),
        ecsTask: mergeEcsTask(target.ecsTask, change.ecsTask, opened.ecsTask),
      },
    ];
  });
  const added = edited.flatMap((target) => {
    const opened = target.id === undefined ? undefined : loadedById.get(target.id);
    if (!opened) return [target];
    const isStored = currentTargets.some((stored) => stored.id === target.id && isOpened(stored));
    // Removed elsewhere: only a target that the user edited comes back, under a new ID
    return isStored || isDeepStrictEqual(target, opened) ? [] : [{ ...target, id: undefined }];
  });
  return [...kept, ...added];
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
