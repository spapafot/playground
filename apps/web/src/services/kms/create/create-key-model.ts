import { toTagMap, type TagDraft } from '../../../utils/tags';
import { buildKeyPolicy, policyJsonError } from '../key-policy';
import {
  isImportableSpec,
  type KeyOrigin,
  keySpecsFor,
  type KeyType,
  SYMMETRIC_KEY_SPEC,
} from '../key-specs';
import type { CreateKeyInput } from '../kms-types';
import { validateAlias, validateKeyTags } from '../kms-validation';

// AWS's limit for a key policy
const MAX_POLICY_LENGTH = 32768;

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
  keyType: KeyType;
  /** Null until chosen: the console selects none when Asymmetric is picked. */
  keyUsage: string | null;
  /** Null for symmetric encryption keys, which have the one spec. */
  keySpec: string | null;
  origin: KeyOrigin;
  importAcknowledged: boolean;
  alias: string;
  description: string;
  tags: TagDraft[];
  administratorArns: string[];
  userArns: string[];
  allowAdministratorsToDelete: boolean;
  /** The policy as edited in step 5's Edit mode; null keeps the generated one. */
  customPolicy: string | null;
}

export function createDefaultValues(): CreateKeyValues {
  return {
    keyType: 'symmetric',
    keyUsage: 'ENCRYPT_DECRYPT',
    keySpec: null,
    origin: 'AWS_KMS',
    importAcknowledged: false,
    alias: '',
    description: '',
    tags: [],
    administratorArns: [],
    userArns: [],
    // Checked in the capture of step 3
    allowAdministratorsToDelete: true,
    customPolicy: null,
  };
}

/** The spec the key gets: the chosen one, or the one spec of symmetric encryption keys. */
export function keySpecOf(values: CreateKeyValues): string | null {
  if (keySpecsFor(values.keyType, values.keyUsage).length === 0) {
    return values.keyType === 'symmetric' && values.keyUsage === 'ENCRYPT_DECRYPT'
      ? SYMMETRIC_KEY_SPEC
      : null;
  }
  return values.keySpec;
}

export interface ConfigureErrors {
  keyUsage: string | null;
  keySpec: string | null;
  origin: string | null;
}

export function validateConfigure(values: CreateKeyValues): ConfigureErrors {
  const keySpec = keySpecOf(values);
  let origin: string | null = null;
  if (values.origin === 'EXTERNAL') {
    if (keySpec !== null && !isImportableSpec(keySpec)) {
      origin = `Key material of ${keySpec} keys cannot be imported. Choose KMS.`;
    } else if (!values.importAcknowledged) {
      origin = 'Confirm that you understand the implications of using imported key material.';
    }
  }
  return {
    keyUsage: values.keyUsage === null ? 'Choose a key usage.' : null,
    keySpec: values.keyUsage !== null && keySpec === null ? 'Choose a key spec.' : null,
    origin,
  };
}

export interface LabelErrors {
  alias: string | null;
  tags: Array<string | null>;
}

export function validateLabels(values: CreateKeyValues): LabelErrors {
  return { alias: validateAlias(values.alias.trim()), tags: validateKeyTags(values.tags) };
}

export function generatedPolicyFor(values: CreateKeyValues): string {
  return buildKeyPolicy({
    administratorArns: values.administratorArns,
    userArns: values.userArns,
    allowAdministratorsToDelete: values.allowAdministratorsToDelete,
  });
}

/** The policy the key gets: the user's edit from step 5, or the generated one. */
export function policyFor(values: CreateKeyValues): string {
  return values.customPolicy ?? generatedPolicyFor(values);
}

export function validatePolicy(values: CreateKeyValues): string | null {
  if (values.customPolicy === null) return null;
  if (values.customPolicy.length > MAX_POLICY_LENGTH) {
    return `The key policy must be ${MAX_POLICY_LENGTH} characters or fewer.`;
  }
  return policyJsonError(values.customPolicy);
}

export function isStepValid(stepIndex: number, values: CreateKeyValues): boolean {
  if (stepIndex === STEP_INDEX.configure) {
    return Object.values(validateConfigure(values)).every((message) => message === null);
  }
  if (stepIndex === STEP_INDEX.labels) {
    const errors = validateLabels(values);
    return errors.alias === null && errors.tags.every((message) => message === null);
  }
  if (stepIndex === STEP_INDEX.policy) return validatePolicy(values) === null;
  return true;
}

export function buildCreateKeyInput(values: CreateKeyValues): CreateKeyInput {
  return {
    alias: values.alias.trim(),
    description: values.description.trim(),
    tags: toTagMap(values.tags),
    policy: policyFor(values),
    keySpec: keySpecOf(values) ?? SYMMETRIC_KEY_SPEC,
    keyUsage: values.keyUsage ?? 'ENCRYPT_DECRYPT',
    origin: values.origin,
  };
}
