import type { Target } from '@aws-sdk/client-eventbridge';

export const TARGET_ID_PATTERN = /^[\w.-]{1,64}$/;
const TARGET_ID_PREFIX = 'Target';
const FIFO_SUFFIX = '.fifo';

export type TargetKind = 'sqs' | 'sns' | 'lambda' | 'events' | 'other';

export interface RuleTarget {
  id: string;
  arn: string;
  kind: TargetKind;
  sqsMessageGroupId: string | null;
  roleArn: string | null;
}

export interface RuleTargetInput {
  /** Kept when editing; generated for new targets. */
  id?: string;
  arn: string;
  sqsMessageGroupId?: string;
  roleArn?: string;
}

export interface TargetChanges {
  toPut: Array<RuleTargetInput & { id: string }>;
  toRemove: string[];
}

/** The service segment of an ARN decides how the console labels and links a target. */
export function targetKindFromArn(arn: string): TargetKind {
  const service = arn.split(':')[2];
  switch (service) {
    case 'sqs':
    case 'sns':
    case 'lambda':
    case 'events':
      return service;
    default:
      return 'other';
  }
}

export function isFifoQueueArn(arn: string): boolean {
  return targetKindFromArn(arn) === 'sqs' && arn.endsWith(FIFO_SUFFIX);
}

export function toRuleTarget(target: Target): RuleTarget {
  const arn = target.Arn ?? '';
  return {
    id: target.Id ?? '',
    arn,
    kind: targetKindFromArn(arn),
    sqsMessageGroupId: target.SqsParameters?.MessageGroupId ?? null,
    roleArn: target.RoleArn ?? null,
  };
}

export function toSdkTarget(target: RuleTargetInput & { id: string }): Target {
  return {
    Id: target.id,
    Arn: target.arn,
    RoleArn: target.roleArn,
    SqsParameters: target.sqsMessageGroupId
      ? { MessageGroupId: target.sqsMessageGroupId }
      : undefined,
  };
}

/** Keeps the IDs the caller sent and numbers the others Target1, Target2, ... without clashes. */
export function assignTargetIds(
  targets: RuleTargetInput[],
  reservedIds: Iterable<string> = [],
): Array<RuleTargetInput & { id: string }> {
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

function isSameTarget(current: RuleTarget, desired: RuleTargetInput): boolean {
  return (
    current.arn === desired.arn &&
    current.sqsMessageGroupId === (desired.sqsMessageGroupId ?? null) &&
    current.roleArn === (desired.roleArn ?? null)
  );
}

/** Works out which targets PutTargets must write and which IDs RemoveTargets must drop. */
export function diffTargets(current: RuleTarget[], desired: RuleTargetInput[]): TargetChanges {
  const currentById = new Map(current.map((target) => [target.id, target]));
  // New targets must not take the ID of a target that is about to be removed
  const withIds = assignTargetIds(desired, currentById.keys());
  const desiredIds = new Set(withIds.map((target) => target.id));

  return {
    toPut: withIds.filter((target) => {
      const existing = currentById.get(target.id);
      return !existing || !isSameTarget(existing, target);
    }),
    toRemove: current.map((target) => target.id).filter((id) => !desiredIds.has(id)),
  };
}
