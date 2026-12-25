import { type TagDraft, toTagMap } from '../../../utils/tags';
import { changedFields } from '../../../utils/changed-fields';
import { another, type Rebased, rebaseForm } from '../components/rebase-form';
import { ENFORCEMENT_MODE_LABELS } from './policy-format';
import type {
  CreatePolicyEngineInput,
  CreatePolicyInput,
  EnforcementMode,
  Policy,
  UpdatePolicyInput,
} from './policy-types';

const NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,47}$/;
export const MAX_DESCRIPTION_LENGTH = 4096;
const MIN_STATEMENT_LENGTH = 35;
const MAX_STATEMENT_LENGTH = 10_000;

export const NAME_CONSTRAINT =
  'Start with a letter. Use up to 48 letters, numbers and underscores (_).';
export const DESCRIPTION_CONSTRAINT = 'Up to 4,096 characters.';
export const STATEMENT_CONSTRAINT = 'Between 35 and 10,000 characters.';

export interface PolicyFormValues {
  name: string;
  description: string;
  enforcementMode: EnforcementMode;
  statement: string;
}

export type PolicyFormErrors = Record<'name' | 'description' | 'statement', string | null>;

export const EMPTY_POLICY_FORM: PolicyFormValues = {
  name: '',
  description: '',
  enforcementMode: 'ACTIVE',
  statement: '',
};

export function nameError(name: string): string | null {
  if (!name) return 'Enter a name.';
  return NAME_PATTERN.test(name) ? null : NAME_CONSTRAINT;
}

export function descriptionError(description: string): string | null {
  return description.length > MAX_DESCRIPTION_LENGTH ? DESCRIPTION_CONSTRAINT : null;
}

/** The service keeps the old description when it is asked to remove it. */
export function changedDescriptionError(stored: string | null, description: string): string | null {
  if (stored && !description) return 'A description can be changed but not removed.';
  return descriptionError(description);
}

function statementError(statement: string): string | null {
  if (!statement.trim()) return 'Enter a policy statement.';
  const { length } = statement.trim();
  return length < MIN_STATEMENT_LENGTH || length > MAX_STATEMENT_LENGTH
    ? STATEMENT_CONSTRAINT
    : null;
}

export function toCreatePolicyEngineInput(
  { name, description }: { name: string; description: string },
  tags: readonly TagDraft[],
): CreatePolicyEngineInput {
  const tagMap = toTagMap([...tags]);
  return {
    name,
    ...(description ? { description } : {}),
    ...(Object.keys(tagMap).length > 0 ? { tags: tagMap } : {}),
  };
}

export function validatePolicyForm(values: PolicyFormValues): PolicyFormErrors {
  return {
    name: nameError(values.name),
    description: descriptionError(values.description),
    statement: statementError(values.statement),
  };
}

export function toCreatePolicyInput(values: PolicyFormValues): CreatePolicyInput {
  const { name, description, enforcementMode, statement } = values;
  return {
    name,
    enforcementMode,
    statement: statement.trim(),
    ...(description ? { description } : {}),
  };
}

export function policyFormValues(policy: Policy): PolicyFormValues {
  return {
    name: policy.name,
    description: policy.description ?? '',
    enforcementMode: policy.enforcementMode ?? 'ACTIVE',
    statement: policy.statement ?? '',
  };
}

export function validatePolicyChanges(opened: Policy, values: PolicyFormValues): PolicyFormErrors {
  return {
    name: null,
    description: changedDescriptionError(opened.description, values.description),
    // A policy that names a generated one has no statement to check
    statement:
      values.statement === (opened.statement ?? '') ? null : statementError(values.statement),
  };
}

/** Null when the user changed nothing. */
export function toUpdatePolicyInput(
  opened: Policy,
  values: PolicyFormValues,
): UpdatePolicyInput | null {
  const { description, enforcementMode, statement } = changedFields(
    policyFormValues(opened),
    values,
  );
  const changes = {
    ...(description === undefined ? {} : { description }),
    ...(enforcementMode === undefined ? {} : { enforcementMode }),
    ...(statement === undefined ? {} : { statement: statement.trim() }),
  };
  if (Object.keys(changes).length === 0) return null;
  return { ...changes, loaded: { updatedAt: opened.updatedAt } };
}

export function rebasePolicyValues(
  opened: Policy,
  edited: PolicyFormValues,
  stored: Policy,
): Rebased<PolicyFormValues> {
  return rebaseForm(policyFormValues(opened), edited, policyFormValues(stored), {
    description: another('description'),
    enforcementMode: (mode) => `Enforcement mode ${ENFORCEMENT_MODE_LABELS[mode]}`,
    statement: another('policy statement'),
  });
}
