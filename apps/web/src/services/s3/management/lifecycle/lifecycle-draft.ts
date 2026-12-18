import {
  getObjectFilterError,
  MATCH_ALL_OBJECTS,
  type ObjectFilterDraft,
  toObjectFilter,
  toObjectFilterDraft,
} from '../../filters/object-filter';
import type { LifecycleFilter, LifecycleRule, LifecycleRuleInput } from '../management-types';
import { getSizeError, NO_SIZE, type SizeDraft, toBytes, toSizeDraft } from './object-size';

const MAX_NAME_LENGTH = 255;
const MAX_NEWER_VERSIONS = 100;
const DEFAULT_TRANSITION_DAYS = '30';
const DEFAULT_TRANSITION_CLASS = 'STANDARD_IA';
const WHOLE_NUMBER = /^\d+$/;

const DAYS_ERROR = 'Enter a whole number of days, 1 or more.';
const TRANSITION_DAYS_ERROR = 'Enter a whole number of days, 0 or more.';
const NEWER_VERSIONS_ERROR = `Enter a number from 1 to ${MAX_NEWER_VERSIONS}, or nothing.`;

/** The checkboxes under "Lifecycle rule actions". */
export interface LifecycleActions {
  transitionCurrent: boolean;
  transitionNoncurrent: boolean;
  expireCurrent: boolean;
  expireNoncurrent: boolean;
  cleanUp: boolean;
}

/** One transition row; newerVersions is used for noncurrent versions only. */
export interface TransitionDraft {
  storageClass: string;
  days: string;
  newerVersions: string;
}

export interface LifecycleDraft {
  name: string;
  enabled: boolean;
  filter: ObjectFilterDraft;
  minObjectSize: SizeDraft;
  maxObjectSize: SizeDraft;
  isAllObjectsAcknowledged: boolean;
  actions: LifecycleActions;
  transitions: TransitionDraft[];
  noncurrentTransitions: TransitionDraft[];
  expirationDays: string;
  noncurrentExpirationDays: string;
  noncurrentExpirationNewerVersions: string;
  deletesExpiredDeleteMarkers: boolean;
  abortsIncompleteUploads: boolean;
  abortIncompleteUploadsDays: string;
}

export const NEW_TRANSITION: TransitionDraft = {
  storageClass: DEFAULT_TRANSITION_CLASS,
  days: DEFAULT_TRANSITION_DAYS,
  newerVersions: '',
};

const NEW_RULE: LifecycleDraft = {
  name: '',
  enabled: true,
  filter: { ...MATCH_ALL_OBJECTS, appliesToAll: false },
  minObjectSize: NO_SIZE,
  maxObjectSize: NO_SIZE,
  isAllObjectsAcknowledged: false,
  actions: {
    transitionCurrent: false,
    transitionNoncurrent: false,
    expireCurrent: false,
    expireNoncurrent: false,
    cleanUp: false,
  },
  transitions: [NEW_TRANSITION],
  noncurrentTransitions: [NEW_TRANSITION],
  expirationDays: '',
  noncurrentExpirationDays: '',
  noncurrentExpirationNewerVersions: '',
  deletesExpiredDeleteMarkers: false,
  abortsIncompleteUploads: false,
  abortIncompleteUploadsDays: '',
};

function toText(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

function toNumber(text: string): number | null {
  return text.trim() ? Number(text) : null;
}

export function toLifecycleDraft(rule: LifecycleRule | undefined): LifecycleDraft {
  if (!rule) return NEW_RULE;
  const { minObjectSize, maxObjectSize } = rule.filter;
  const filter = toObjectFilterDraft(rule.filter);
  const appliesToAll = filter.appliesToAll && minObjectSize === null && maxObjectSize === null;
  return {
    name: rule.name,
    enabled: rule.enabled,
    filter: { ...filter, appliesToAll },
    minObjectSize: toSizeDraft(minObjectSize),
    maxObjectSize: toSizeDraft(maxObjectSize),
    // The rule exists already, so this was confirmed before
    isAllObjectsAcknowledged: appliesToAll,
    actions: {
      transitionCurrent: rule.transitions.length > 0,
      transitionNoncurrent: rule.noncurrentTransitions.length > 0,
      expireCurrent: rule.expirationDays !== null,
      expireNoncurrent: rule.noncurrentExpiration !== null,
      cleanUp: rule.deletesExpiredDeleteMarkers || rule.abortIncompleteUploadsDays !== null,
    },
    transitions:
      rule.transitions.length > 0
        ? rule.transitions.map(({ days, storageClass }) => ({
            storageClass,
            days: String(days),
            newerVersions: '',
          }))
        : [NEW_TRANSITION],
    noncurrentTransitions:
      rule.noncurrentTransitions.length > 0
        ? rule.noncurrentTransitions.map(({ days, storageClass, newerVersions }) => ({
            storageClass,
            days: String(days),
            newerVersions: toText(newerVersions),
          }))
        : [NEW_TRANSITION],
    expirationDays: toText(rule.expirationDays),
    noncurrentExpirationDays: toText(rule.noncurrentExpiration?.days),
    noncurrentExpirationNewerVersions: toText(rule.noncurrentExpiration?.newerVersions),
    deletesExpiredDeleteMarkers: rule.deletesExpiredDeleteMarkers,
    abortsIncompleteUploads: rule.abortIncompleteUploadsDays !== null,
    abortIncompleteUploadsDays: toText(rule.abortIncompleteUploadsDays),
  };
}

function toLifecycleFilter(draft: LifecycleDraft): LifecycleFilter {
  const { appliesToAll } = draft.filter;
  return {
    ...toObjectFilter(draft.filter),
    minObjectSize: appliesToAll ? null : toBytes(draft.minObjectSize),
    maxObjectSize: appliesToAll ? null : toBytes(draft.maxObjectSize),
  };
}

/** S3 refuses the clean-up actions on rules that filter by tag or by size. */
export function canCleanUp(draft: LifecycleDraft): boolean {
  if (draft.filter.appliesToAll) return true;
  return draft.filter.tags.length === 0 && !hasSizeFilter(draft);
}

export function hasSizeFilter(draft: LifecycleDraft): boolean {
  return Boolean(draft.minObjectSize.value.trim() || draft.maxObjectSize.value.trim());
}

/** What is sent: only the settings of the chosen actions. */
export function toLifecycleRule(draft: LifecycleDraft): LifecycleRuleInput {
  const { actions } = draft;
  const cleansUp = actions.cleanUp && canCleanUp(draft);
  return {
    name: draft.name.trim(),
    enabled: draft.enabled,
    filter: toLifecycleFilter(draft),
    transitions: actions.transitionCurrent
      ? draft.transitions.map(({ days, storageClass }) => ({ days: Number(days), storageClass }))
      : [],
    expirationDays: actions.expireCurrent ? toNumber(draft.expirationDays) : null,
    deletesExpiredDeleteMarkers:
      cleansUp && draft.deletesExpiredDeleteMarkers && !actions.expireCurrent,
    noncurrentTransitions: actions.transitionNoncurrent
      ? draft.noncurrentTransitions.map(({ days, storageClass, newerVersions }) => ({
          days: Number(days),
          storageClass,
          newerVersions: toNumber(newerVersions),
        }))
      : [],
    noncurrentExpiration: actions.expireNoncurrent
      ? {
          days: Number(draft.noncurrentExpirationDays),
          newerVersions: toNumber(draft.noncurrentExpirationNewerVersions),
        }
      : null,
    abortIncompleteUploadsDays:
      cleansUp && draft.abortsIncompleteUploads ? toNumber(draft.abortIncompleteUploadsDays) : null,
  };
}

export interface TransitionErrors {
  days?: string;
  newerVersions?: string;
}

export interface LifecycleErrors {
  name?: string;
  filter?: string;
  minObjectSize?: string;
  maxObjectSize?: string;
  acknowledgement?: string;
  actions?: string;
  transitions: TransitionErrors[];
  noncurrentTransitions: TransitionErrors[];
  expirationDays?: string;
  noncurrentExpirationDays?: string;
  noncurrentExpirationNewerVersions?: string;
  cleanUp?: string;
  abortIncompleteUploadsDays?: string;
}

function getNameError(name: string, takenNames: string[]): string | undefined {
  if (!name) return 'Enter a rule name.';
  if (name.length > MAX_NAME_LENGTH) return `Use up to ${MAX_NAME_LENGTH} characters.`;
  return takenNames.includes(name) ? `A rule named "${name}" already exists.` : undefined;
}

function getDaysError(text: string): string | undefined {
  return WHOLE_NUMBER.test(text.trim()) && Number(text) > 0 ? undefined : DAYS_ERROR;
}

function getNewerVersionsError(text: string): string | undefined {
  const value = text.trim();
  if (!value) return undefined;
  const isValid =
    WHOLE_NUMBER.test(value) && Number(value) >= 1 && Number(value) <= MAX_NEWER_VERSIONS;
  return isValid ? undefined : NEWER_VERSIONS_ERROR;
}

function getTransitionErrors(transition: TransitionDraft): TransitionErrors {
  return {
    days: WHOLE_NUMBER.test(transition.days.trim()) ? undefined : TRANSITION_DAYS_ERROR,
    newerVersions: getNewerVersionsError(transition.newerVersions),
  };
}

function getActionsError(draft: LifecycleDraft): string | undefined {
  const isAnyChosen = Object.values(draft.actions).some((isChosen) => isChosen);
  return isAnyChosen ? undefined : 'Choose at least one lifecycle rule action.';
}

function getCleanUpError(draft: LifecycleDraft): string | undefined {
  if (!draft.actions.cleanUp) return undefined;
  if (!canCleanUp(draft)) {
    return 'These actions are not supported when filtering by object tags or object size.';
  }
  const removesMarkers = draft.deletesExpiredDeleteMarkers && !draft.actions.expireCurrent;
  return removesMarkers || draft.abortsIncompleteUploads
    ? undefined
    : 'Choose what the rule deletes.';
}

/** The form errors. S3 itself checks how the days of several actions fit together. */
export function getLifecycleErrors(draft: LifecycleDraft, takenNames: string[]): LifecycleErrors {
  const { actions, filter } = draft;
  const isFiltered = !filter.appliesToAll;
  return {
    name: getNameError(draft.name.trim(), takenNames),
    filter: getObjectFilterError(filter, hasSizeFilter(draft)) ?? undefined,
    minObjectSize: isFiltered ? getSizeError(draft.minObjectSize) : undefined,
    maxObjectSize: isFiltered ? getSizeError(draft.maxObjectSize) : undefined,
    acknowledgement:
      filter.appliesToAll && !draft.isAllObjectsAcknowledged
        ? 'Acknowledge that the rule applies to all objects in the bucket.'
        : undefined,
    actions: getActionsError(draft),
    transitions: actions.transitionCurrent ? draft.transitions.map(getTransitionErrors) : [],
    noncurrentTransitions: actions.transitionNoncurrent
      ? draft.noncurrentTransitions.map(getTransitionErrors)
      : [],
    expirationDays: actions.expireCurrent ? getDaysError(draft.expirationDays) : undefined,
    noncurrentExpirationDays: actions.expireNoncurrent
      ? getDaysError(draft.noncurrentExpirationDays)
      : undefined,
    noncurrentExpirationNewerVersions: actions.expireNoncurrent
      ? getNewerVersionsError(draft.noncurrentExpirationNewerVersions)
      : undefined,
    cleanUp: getCleanUpError(draft),
    abortIncompleteUploadsDays:
      actions.cleanUp && draft.abortsIncompleteUploads
        ? getDaysError(draft.abortIncompleteUploadsDays)
        : undefined,
  };
}

export function hasLifecycleErrors(errors: LifecycleErrors): boolean {
  const { transitions, noncurrentTransitions, ...fields } = errors;
  return (
    Object.values(fields).some((error) => error !== undefined) ||
    [...transitions, ...noncurrentTransitions].some(
      (row) => row.days !== undefined || row.newerVersions !== undefined,
    )
  );
}
