import { EMPTY_VALUE } from '../../../config';

export type LifecycleTagStatus = 'any' | 'untagged' | 'tagged';
export type LifecycleCountType = 'sinceImagePushed' | 'imageCountMoreThan';

/** The console calls the transition to the archive storage class "Archive". */
export type LifecycleActionType = 'expire' | 'transition';
export type LifecycleAction =
  { type: 'expire' } | { type: 'transition'; targetStorageClass: string };

/** One rule of the policy document, in the field names that ECR uses. */
export interface LifecycleRule {
  rulePriority: number;
  description?: string;
  selection: {
    tagStatus: LifecycleTagStatus;
    tagPrefixList?: string[];
    tagPatternList?: string[];
    countType: LifecycleCountType;
    countUnit?: 'days';
    countNumber: number;
    /** Not on the form, which keeps what another client stored. */
    storageClass?: string;
  };
  action: LifecycleAction;
}

export type ImageStatusId = 'any' | 'untagged' | 'prefix' | 'pattern';

export interface LifecycleRuleValues {
  priority: string;
  description: string;
  imageStatus: ImageStatusId;
  /** Comma separated: tags never hold a comma. */
  tags: string;
  countType: LifecycleCountType;
  count: string;
  action: LifecycleActionType;
}

export type LifecycleRuleErrors = Partial<Record<'priority' | 'tags' | 'count', string>>;

export const IMAGE_STATUS_LABELS: Record<ImageStatusId, string> = {
  pattern: 'Tagged (wildcard matching)',
  prefix: 'Tagged (prefix matching)',
  untagged: 'Untagged',
  any: 'Any',
};
export const COUNT_TYPE_LABELS: Record<LifecycleCountType, string> = {
  sinceImagePushed: 'Days since image created',
  imageCountMoreThan: 'Image count',
};
export const ACTION_LABELS: Record<LifecycleActionType, string> = {
  expire: 'Expire',
  transition: 'Archive',
};

/** The only class that ECR moves images to. */
const ARCHIVE_STORAGE_CLASS = 'archive';

const DEFAULT_COUNT = '14';
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const MAX_WILDCARDS = 4;
const TAG_PREFIX_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/;
const TAG_WILDCARD_PATTERN = /^[A-Za-z0-9_.*-]{1,128}$/;

/** The rules of a policy document; none for a document that has no rules. */
export function lifecycleRulesOf(policy: string | null | undefined): LifecycleRule[] {
  if (!policy) return [];
  try {
    const { rules } = JSON.parse(policy) as { rules?: unknown };
    return Array.isArray(rules) ? (rules as LifecycleRule[]) : [];
  } catch {
    return [];
  }
}

export function toLifecyclePolicyText(rules: readonly LifecycleRule[]): string {
  const sortedRules = [...rules].sort((left, right) => left.rulePriority - right.rulePriority);
  return JSON.stringify({ rules: sortedRules }, null, 2);
}

/** Rules run from the lowest number up, so a new one goes after the others. */
export function newLifecycleRuleValues(rules: readonly LifecycleRule[]): LifecycleRuleValues {
  const highestPriority = Math.max(0, ...rules.map((rule) => rule.rulePriority));
  return {
    priority: String(highestPriority + 1),
    description: '',
    imageStatus: 'untagged',
    tags: '',
    countType: 'sinceImagePushed',
    count: DEFAULT_COUNT,
    action: 'expire',
  };
}

function imageStatusOf({ selection }: LifecycleRule): ImageStatusId {
  if (selection.tagStatus !== 'tagged') return selection.tagStatus;
  return selection.tagPatternList ? 'pattern' : 'prefix';
}

export function toLifecycleRuleValues(rule: LifecycleRule): LifecycleRuleValues {
  const { selection } = rule;
  return {
    priority: String(rule.rulePriority),
    description: rule.description ?? '',
    imageStatus: imageStatusOf(rule),
    tags: (selection.tagPatternList ?? selection.tagPrefixList ?? []).join(', '),
    countType: selection.countType,
    count: String(selection.countNumber),
    action: rule.action.type,
  };
}

function splitTags(text: string): string[] {
  return text
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function validateCount(text: string): string | undefined {
  if (!WHOLE_NUMBER_PATTERN.test(text.trim()) || Number(text) < 1) {
    return 'Enter a whole number of 1 or more.';
  }
  return Number.isSafeInteger(Number(text)) ? undefined : 'Enter a smaller number.';
}

function validatePriority(
  { priority, imageStatus }: LifecycleRuleValues,
  otherRules: readonly LifecycleRule[],
): string | undefined {
  const numberError = validateCount(priority);
  if (numberError) return numberError;
  const value = Number(priority);
  if (otherRules.some((rule) => rule.rulePriority === value)) {
    return 'Another rule already has this priority.';
  }
  const ruleForAny = otherRules.find((rule) => rule.selection.tagStatus === 'any');
  if (imageStatus === 'any') {
    if (ruleForAny) return `Rule ${ruleForAny.rulePriority} already selects images of any status.`;
    return otherRules.some((rule) => rule.rulePriority > value)
      ? 'A rule for images of any status must have the highest number.'
      : undefined;
  }
  return ruleForAny && ruleForAny.rulePriority < value
    ? `Enter a number below ${ruleForAny.rulePriority}, the rule for images of any status.`
    : undefined;
}

function validateTags({ imageStatus, tags }: LifecycleRuleValues): string | undefined {
  if (imageStatus !== 'prefix' && imageStatus !== 'pattern') return undefined;
  const values = splitTags(tags);
  if (values.length === 0) {
    return imageStatus === 'prefix' ? 'Enter a tag prefix.' : 'Enter a tag pattern.';
  }
  if (imageStatus === 'prefix') {
    return values.every((tag) => TAG_PREFIX_PATTERN.test(tag))
      ? undefined
      : 'Tag prefixes use letters, numbers and _.-, up to 128 characters each.';
  }
  if (!values.every((tag) => TAG_WILDCARD_PATTERN.test(tag))) {
    return 'Tag patterns use letters, numbers and _.-*, up to 128 characters each.';
  }
  return values.every((tag) => tag.split('*').length - 1 <= MAX_WILDCARDS)
    ? undefined
    : `A tag pattern has at most ${MAX_WILDCARDS} wildcards.`;
}

export function validateLifecycleRule(
  values: LifecycleRuleValues,
  otherRules: readonly LifecycleRule[],
): LifecycleRuleErrors {
  return {
    priority: validatePriority(values, otherRules),
    tags: validateTags(values),
    count: validateCount(values.count),
  };
}

/** The rule that the form describes. An edited rule keeps what the form doesn't show. */
export function toLifecycleRule(
  values: LifecycleRuleValues,
  openedRule?: LifecycleRule | null,
): LifecycleRule {
  const storageClass = openedRule?.selection.storageClass;
  const isTagged = values.imageStatus === 'prefix' || values.imageStatus === 'pattern';
  const description = values.description.trim();
  return {
    rulePriority: Number(values.priority),
    ...(description && { description }),
    selection: {
      tagStatus: isTagged ? 'tagged' : (values.imageStatus as 'any' | 'untagged'),
      ...(values.imageStatus === 'prefix' && { tagPrefixList: splitTags(values.tags) }),
      ...(values.imageStatus === 'pattern' && { tagPatternList: splitTags(values.tags) }),
      countType: values.countType,
      ...(values.countType === 'sinceImagePushed' && { countUnit: 'days' as const }),
      countNumber: Number(values.count),
      ...(storageClass && { storageClass }),
    },
    action:
      values.action === 'transition'
        ? { type: 'transition', targetStorageClass: ARCHIVE_STORAGE_CLASS }
        : { type: 'expire' },
  };
}

/** AWS selects an image that matches all the tags of such a rule, the emulator one of them. */
export function hasSeveralTags({ selection }: LifecycleRule): boolean {
  return (selection.tagPatternList ?? selection.tagPrefixList ?? []).length > 1;
}

/** "Tagged (prefix matching): v, release". */
export function formatImageStatus(rule: LifecycleRule): string {
  const label = IMAGE_STATUS_LABELS[imageStatusOf(rule)];
  const { tags } = toLifecycleRuleValues(rule);
  return tags ? `${label}: ${tags}` : label;
}

export function formatLifecycleCount({ selection }: LifecycleRule): string {
  const { countType, countNumber } = selection;
  if (countType === 'imageCountMoreThan') return `More than ${countNumber}`;
  return `${countNumber} ${countNumber === 1 ? 'day' : 'days'} since pushed`;
}

export function formatRuleCount(count: number): string {
  if (count === 0) return 'No rules';
  return count === 1 ? '1 rule' : `${count} rules`;
}

/** "Expire", for the "expire" of a rule and the "EXPIRE" of a preview. */
export function formatLifecycleAction(action: string): string {
  const label = ACTION_LABELS[action.toLowerCase() as LifecycleActionType] as string | undefined;
  return label ?? (action || EMPTY_VALUE);
}
