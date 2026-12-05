import { toTagMap, type TagDraft } from '../../../utils/tags';
import { buildKeyPolicy } from '../key-policy';
import type { CreateKeyInput } from '../kms-types';
import { validateAlias, validateKeyTags } from '../kms-validation';

export const STEP_INDEX = {
  configure: 0,
  labels: 1,
  administrators: 2,
  users: 3,
  policy: 4,
  review: 5,
} as const;

export const STEP_TITLES = [
  'Configure key',
  'Add labels',
  'Define key administrative permissions',
  'Define key usage permissions',
  'Edit key policy',
  'Review',
] as const;

export interface CreateKeyValues {
  alias: string;
  description: string;
  tags: TagDraft[];
  administratorArns: string[];
  userArns: string[];
  allowAdministratorsToDelete: boolean;
}

export function createDefaultValues(): CreateKeyValues {
  return {
    alias: '',
    description: '',
    tags: [],
    administratorArns: [],
    userArns: [],
    // Checked in the capture of step 3
    allowAdministratorsToDelete: true,
  };
}

export interface LabelErrors {
  alias: string | null;
  tags: Array<string | null>;
}

export function validateLabels(values: CreateKeyValues): LabelErrors {
  return { alias: validateAlias(values.alias.trim()), tags: validateKeyTags(values.tags) };
}

/** Only step 2 has required fields; the permission steps are optional. */
export function isStepValid(stepIndex: number, values: CreateKeyValues): boolean {
  if (stepIndex !== STEP_INDEX.labels) return true;
  const errors = validateLabels(values);
  return errors.alias === null && errors.tags.every((message) => message === null);
}

export function policyFor(values: CreateKeyValues): string {
  return buildKeyPolicy({
    administratorArns: values.administratorArns,
    userArns: values.userArns,
    allowAdministratorsToDelete: values.allowAdministratorsToDelete,
  });
}

export function buildCreateKeyInput(values: CreateKeyValues): CreateKeyInput {
  return {
    alias: values.alias.trim(),
    description: values.description.trim(),
    tags: toTagMap(values.tags),
    policy: policyFor(values),
  };
}
