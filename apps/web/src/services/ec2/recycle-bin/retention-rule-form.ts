import type { RecycleBinResourceType } from '../ec2-paths';
import { fromTagDrafts } from '../load-balancers/ElbTags';
import { isWholeNumberIn } from '../shared/whole-number';
import { validateTags, type TagDraft } from '../../../utils/tags';
import { validatePlainTags } from '../shared/plain-tags';
import type {
  CreateRetentionRuleInput,
  RetentionRule,
  RetentionRuleChanges,
  RetentionRuleSettings,
  RuleTag,
} from './recycle-bin-api';
import { RESOURCE_TYPES } from './recycle-bin-format';

export const MAX_RESOURCE_TAGS = 50;
export const MAX_EXCLUSION_TAGS = 5;
export const MIN_UNLOCK_DELAY_DAYS = 7;
export const MAX_UNLOCK_DELAY_DAYS = 30;
const MAX_NAME_LENGTH = 256;
const MAX_DESCRIPTION_LENGTH = 255;
const DEFAULT_RETENTION_DAYS = '7';

export interface RetentionRuleDraft {
  name: string;
  description: string;
  resourceType: RecycleBinResourceType;
  appliesToAll: boolean;
  resourceTags: TagDraft[];
  excludeResourceTags: TagDraft[];
  retentionDays: string;
  isLocked: boolean;
  unlockDelayDays: string;
  isLockAcknowledged: boolean;
  tags: TagDraft[];
}

export const EMPTY_RETENTION_RULE: RetentionRuleDraft = {
  name: '',
  description: '',
  resourceType: 'EBS_SNAPSHOT',
  appliesToAll: false,
  resourceTags: [],
  excludeResourceTags: [],
  retentionDays: DEFAULT_RETENTION_DAYS,
  isLocked: false,
  unlockDelayDays: String(MIN_UNLOCK_DELAY_DAYS),
  isLockAcknowledged: false,
  tags: [],
};

function toDrafts(tags: readonly RuleTag[]): TagDraft[] {
  return tags.map(({ key, value }) => ({ key, value: value ?? '' }));
}

export function toRetentionRuleDraft(rule: RetentionRule): RetentionRuleDraft {
  return {
    ...EMPTY_RETENTION_RULE,
    name: rule.name ?? '',
    description: rule.description ?? '',
    resourceType: rule.resourceType,
    appliesToAll: rule.resourceTags.length === 0,
    resourceTags: toDrafts(rule.resourceTags),
    excludeResourceTags: toDrafts(rule.excludeResourceTags),
    retentionDays: rule.retentionDays === null ? '' : String(rule.retentionDays),
  };
}

/** The lock covers a whole resource type, without exclusions. */
export function canBeLocked(draft: RetentionRuleDraft): boolean {
  return draft.appliesToAll && draft.excludeResourceTags.length === 0;
}

export interface RetentionRuleErrors {
  name?: string;
  description?: string;
  /** Under the tag editor, when a rule for some resources names no tag. */
  resourceTags?: string;
  resourceTagRows: Array<string | null>;
  excludeResourceTagRows: Array<string | null>;
  retentionDays?: string;
  unlockDelayDays?: string;
  lockAcknowledgement?: string;
  tagRows: Array<string | null>;
}

export function validateUnlockDelay(days: string): string | undefined {
  return isWholeNumberIn(days, MIN_UNLOCK_DELAY_DAYS, MAX_UNLOCK_DELAY_DAYS)
    ? undefined
    : `Enter a whole number of days from ${MIN_UNLOCK_DELAY_DAYS} to ${MAX_UNLOCK_DELAY_DAYS}.`;
}

export const LOCK_ACKNOWLEDGEMENT_ERROR = 'Confirm that you understand this.';

/** Like the tags of a resource, but a rule can name one key with several values. */
function validateRuleTags(tags: TagDraft[]): Array<string | null> {
  return tags.map((tag, index) => {
    const isRepeated = tags.some(
      (other, otherIndex) =>
        otherIndex < index && other.key.trim() === tag.key.trim() && other.value === tag.value,
    );
    if (isRepeated && tag.key.trim()) return 'This tag is in the list already.';
    return validateTags([tag])[0] ?? null;
  });
}

export function validateRetentionRule(draft: RetentionRuleDraft): RetentionRuleErrors {
  const { maxRetentionDays, plural } = RESOURCE_TYPES[draft.resourceType];
  const isLocking = draft.isLocked && canBeLocked(draft);
  return {
    name:
      draft.name.trim().length > MAX_NAME_LENGTH
        ? `A name can have up to ${MAX_NAME_LENGTH} characters.`
        : undefined,
    description:
      draft.description.trim().length > MAX_DESCRIPTION_LENGTH
        ? `A description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
        : undefined,
    resourceTags:
      !draft.appliesToAll && draft.resourceTags.length === 0
        ? 'Add a tag, or apply the rule to all resources.'
        : undefined,
    resourceTagRows: draft.appliesToAll ? [] : validateRuleTags(draft.resourceTags),
    excludeResourceTagRows: draft.appliesToAll ? validateRuleTags(draft.excludeResourceTags) : [],
    retentionDays: isWholeNumberIn(draft.retentionDays, 1, maxRetentionDays)
      ? undefined
      : `Enter a whole number of days from 1 to ${maxRetentionDays} for ${plural}.`,
    unlockDelayDays: isLocking ? validateUnlockDelay(draft.unlockDelayDays) : undefined,
    lockAcknowledgement:
      isLocking && !draft.isLockAcknowledged ? LOCK_ACKNOWLEDGEMENT_ERROR : undefined,
    tagRows: validatePlainTags(draft.tags),
  };
}

export function hasErrors(errors: RetentionRuleErrors): boolean {
  return Object.values(errors).some((error) =>
    Array.isArray(error) ? error.some((row) => row !== null) : error !== undefined,
  );
}

function toRuleTags(drafts: readonly TagDraft[]): RuleTag[] {
  return drafts.map(({ key, value }) => ({ key: key.trim(), value: value || null }));
}

export function toRetentionRuleSettings(draft: RetentionRuleDraft): RetentionRuleSettings {
  return {
    name: draft.name.trim() || undefined,
    description: draft.description.trim() || undefined,
    retentionDays: Number(draft.retentionDays),
    resourceTags: draft.appliesToAll ? [] : toRuleTags(draft.resourceTags),
    excludeResourceTags: draft.appliesToAll ? toRuleTags(draft.excludeResourceTags) : [],
  };
}

/** The tags of a rule count as one setting: they decide together which resources it covers. */
export function toRetentionRuleChanges(
  draft: RetentionRuleDraft,
  rule: RetentionRule,
): RetentionRuleChanges {
  const next = toRetentionRuleSettings(draft);
  const loaded = toRetentionRuleSettings(toRetentionRuleDraft(rule));
  const tagsOf = ({ resourceTags, excludeResourceTags }: RetentionRuleSettings) => ({
    resourceTags,
    excludeResourceTags,
  });
  const hasSameTags = JSON.stringify(tagsOf(next)) === JSON.stringify(tagsOf(loaded));
  return {
    name: next.name === loaded.name ? undefined : (next.name ?? ''),
    description: next.description === loaded.description ? undefined : (next.description ?? ''),
    retentionDays: next.retentionDays === loaded.retentionDays ? undefined : next.retentionDays,
    ...(hasSameTags ? {} : tagsOf(next)),
  };
}

export function toCreateRetentionRuleInput(draft: RetentionRuleDraft): CreateRetentionRuleInput {
  return {
    ...toRetentionRuleSettings(draft),
    resourceType: draft.resourceType,
    unlockDelayDays:
      draft.isLocked && canBeLocked(draft) ? Number(draft.unlockDelayDays) : undefined,
    tags: fromTagDrafts(draft.tags),
  };
}
