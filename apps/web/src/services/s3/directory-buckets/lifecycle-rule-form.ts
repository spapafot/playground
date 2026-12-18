import { wholeNumberError } from '../shared/whole-number';

export interface DirectoryLifecycleRule {
  id: string;
  isEnabled: boolean;
  /** Empty for every object. */
  prefix: string;
  objectSizeGreaterThan: number | null;
  objectSizeLessThan: number | null;
  expirationDays: number | null;
  abortIncompleteUploadDays: number | null;
}

/** The form's text values; empty strings stand for settings that are off. */
export interface RuleDraft {
  id: string;
  isEnabled: boolean;
  isFiltered: boolean;
  prefix: string;
  hasMinimumSize: boolean;
  minimumSize: string;
  hasMaximumSize: boolean;
  maximumSize: string;
  expiresObjects: boolean;
  expirationDays: string;
  abortsUploads: boolean;
  abortDays: string;
}

export type RuleDraftErrors = Partial<Record<keyof RuleDraft | 'actions', string>>;

const MAX_RULE_NAME_LENGTH = 255;

export const EMPTY_RULE_DRAFT: RuleDraft = {
  id: '',
  isEnabled: true,
  isFiltered: true,
  prefix: '',
  hasMinimumSize: false,
  minimumSize: '',
  hasMaximumSize: false,
  maximumSize: '',
  expiresObjects: false,
  expirationDays: '',
  abortsUploads: false,
  abortDays: '',
};

function text(value: number | null): string {
  return value === null ? '' : String(value);
}

export function toRuleDraft(rule: DirectoryLifecycleRule): RuleDraft {
  return {
    id: rule.id,
    isEnabled: rule.isEnabled,
    isFiltered:
      Boolean(rule.prefix) ||
      rule.objectSizeGreaterThan !== null ||
      rule.objectSizeLessThan !== null,
    prefix: rule.prefix,
    hasMinimumSize: rule.objectSizeGreaterThan !== null,
    minimumSize: text(rule.objectSizeGreaterThan),
    hasMaximumSize: rule.objectSizeLessThan !== null,
    maximumSize: text(rule.objectSizeLessThan),
    expiresObjects: rule.expirationDays !== null,
    expirationDays: text(rule.expirationDays),
    abortsUploads: rule.abortIncompleteUploadDays !== null,
    abortDays: text(rule.abortIncompleteUploadDays),
  };
}

export function toRule(draft: RuleDraft): DirectoryLifecycleRule {
  const isOn = (flag: boolean, value: string) => (draft.isFiltered && flag ? Number(value) : null);
  return {
    id: draft.id.trim(),
    isEnabled: draft.isEnabled,
    prefix: draft.isFiltered ? draft.prefix : '',
    objectSizeGreaterThan: isOn(draft.hasMinimumSize, draft.minimumSize),
    objectSizeLessThan: isOn(draft.hasMaximumSize, draft.maximumSize),
    expirationDays: draft.expiresObjects ? Number(draft.expirationDays) : null,
    abortIncompleteUploadDays: draft.abortsUploads ? Number(draft.abortDays) : null,
  };
}

/** Checks a draft against S3's rules; takenIds are the names of the bucket's other rules. */
export function ruleDraftErrors(draft: RuleDraft, takenIds: string[]): RuleDraftErrors {
  const errors: RuleDraftErrors = {};
  const id = draft.id.trim();
  if (!id) errors.id = 'Enter a lifecycle rule name.';
  else if (id.length > MAX_RULE_NAME_LENGTH) errors.id = 'Use up to 255 characters.';
  else if (takenIds.includes(id))
    errors.id = 'Another lifecycle rule of this bucket has this name.';

  const hasSize = draft.isFiltered && (draft.hasMinimumSize || draft.hasMaximumSize);
  if (draft.isFiltered && !draft.prefix && !hasSize) {
    errors.prefix = 'Enter a prefix or an object size, or apply the rule to all objects.';
  }
  if (draft.isFiltered && draft.hasMinimumSize) {
    errors.minimumSize = wholeNumberError(draft.minimumSize, { min: 0 });
  }
  if (draft.isFiltered && draft.hasMaximumSize) {
    errors.maximumSize =
      wholeNumberError(draft.maximumSize, { min: 1 }) ??
      (draft.hasMinimumSize && Number(draft.maximumSize) <= Number(draft.minimumSize)
        ? 'The maximum object size must be larger than the minimum.'
        : undefined);
  }
  if (!draft.expiresObjects && !draft.abortsUploads) {
    errors.actions = 'Choose at least one lifecycle rule action.';
  }
  if (draft.expiresObjects)
    errors.expirationDays = wholeNumberError(draft.expirationDays, { min: 1 });
  if (draft.abortsUploads) {
    errors.abortDays =
      wholeNumberError(draft.abortDays, { min: 1 }) ??
      (hasSize ? 'Incomplete multipart uploads can only be filtered by prefix.' : undefined);
  }
  return Object.fromEntries(Object.entries(errors).filter(([, error]) => error)) as RuleDraftErrors;
}

export function describeRuleScope(rule: DirectoryLifecycleRule): string {
  const parts = [
    rule.prefix ? `Prefix ${rule.prefix}` : '',
    rule.objectSizeGreaterThan === null ? '' : `Larger than ${rule.objectSizeGreaterThan} bytes`,
    rule.objectSizeLessThan === null ? '' : `Smaller than ${rule.objectSizeLessThan} bytes`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'Entire bucket';
}
