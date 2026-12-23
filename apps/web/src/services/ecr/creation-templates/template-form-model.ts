import { fromTagMap, toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import { policyTextError } from '../policy-text';
import {
  isRootPrefix,
  prefixToSend,
  validatePrefix,
  type PrefixChoice,
} from '../registry/registry-prefix';
import {
  createDefaultValues,
  filtersToSend,
  kmsKeyToSend,
  validateExclusionDraft,
  type EncryptionValues,
  type TagMutabilityValues,
} from '../repositories/repository-form-model';
import type {
  CreationTemplate,
  CreationTemplateInput,
  TemplateUse,
} from './creation-templates-queries';

const TEMPLATE_PREFIX_LENGTHS = { minLength: 1, maxLength: 256 };
export const MAX_DESCRIPTION_LENGTH = 256;
const KEY_ARN_PATTERN = /^arn:aws(?:-\w+)*:kms:[\w-]+:\d{12}:key\/\S+$/;

export const TEMPLATE_USES: readonly { id: TemplateUse; label: string; description: string }[] = [
  {
    id: 'PULL_THROUGH_CACHE',
    label: 'Pull through cache',
    description: 'Repositories that a pull through cache rule creates.',
  },
  {
    id: 'REPLICATION',
    label: 'Replication',
    description: 'Repositories that another registry replicates to this one.',
  },
  {
    id: 'CREATE_ON_PUSH',
    label: 'Create on push',
    description: 'Repositories that do not exist yet when an image is pushed to them.',
  },
];

export interface TemplateFormValues extends TagMutabilityValues, EncryptionValues {
  prefix: PrefixChoice;
  description: string;
  appliedFor: TemplateUse[];
  repositoryPolicy: string;
  lifecyclePolicy: string;
  tags: TagDraft[];
}

export interface TemplateFormErrors {
  prefix: string | null;
  description: string | null;
  appliedFor: string | null;
  exclusionDraft: string | null;
  kmsKey: string | null;
  repositoryPolicy: string | null;
  lifecyclePolicy: string | null;
}

export function toTemplateFormValues(template: CreationTemplate | null): TemplateFormValues {
  const defaults = createDefaultValues();
  if (!template) {
    return {
      prefix: { isRoot: false, prefix: '' },
      description: '',
      appliedFor: TEMPLATE_USES.map(({ id }) => id),
      tagMutability: defaults.tagMutability,
      exclusionFilters: [],
      exclusionDraft: '',
      encryptionType: defaults.encryptionType,
      kmsKey: defaults.kmsKey,
      repositoryPolicy: '',
      lifecyclePolicy: '',
      tags: [],
    };
  }
  const isRoot = isRootPrefix(template.prefix);
  return {
    prefix: { isRoot, prefix: isRoot ? '' : template.prefix },
    description: template.description,
    appliedFor: template.appliedFor,
    tagMutability: template.tagMutability,
    exclusionFilters: template.exclusionFilters,
    exclusionDraft: '',
    encryptionType: template.encryptionType,
    kmsKey: template.kmsKey ?? defaults.kmsKey,
    repositoryPolicy: template.repositoryPolicy ?? '',
    lifecyclePolicy: template.lifecyclePolicy ?? '',
    tags: fromTagMap(template.tags),
  };
}

/** The key to send; undefined stands for the AWS managed key, whose alias ECR refuses here. */
function templateKey(values: EncryptionValues): string | undefined {
  const key = kmsKeyToSend(values);
  return key === createDefaultValues().kmsKey ? undefined : key;
}

function validateTemplateKey(values: EncryptionValues): string | null {
  const key = templateKey(values);
  return key === undefined || KEY_ARN_PATTERN.test(key)
    ? null
    : 'Choose a key or enter its ARN. A template takes no alias or key ID.';
}

function optionalPolicyError(text: string): string | null {
  return text.trim() ? policyTextError(text) : null;
}

export function validateTemplateForm(values: TemplateFormValues): TemplateFormErrors {
  return {
    prefix: validatePrefix(values.prefix, TEMPLATE_PREFIX_LENGTHS),
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH
        ? `The description can be at most ${MAX_DESCRIPTION_LENGTH} characters.`
        : null,
    appliedFor: values.appliedFor.length === 0 ? 'Choose at least one.' : null,
    exclusionDraft: validateExclusionDraft(values),
    kmsKey: validateTemplateKey(values),
    repositoryPolicy: optionalPolicyError(values.repositoryPolicy),
    lifecyclePolicy: optionalPolicyError(values.lifecyclePolicy),
  };
}

export function isTemplateFormValid(values: TemplateFormValues): boolean {
  return (
    Object.values(validateTemplateForm(values)).every((error) => error === null) &&
    validateTags(values.tags).every((error) => error === null)
  );
}

export function toTemplateInput(values: TemplateFormValues): {
  prefix: string;
  input: CreationTemplateInput;
} {
  return {
    prefix: prefixToSend(values.prefix),
    input: {
      description: values.description.trim(),
      appliedFor: values.appliedFor,
      tagMutability: values.tagMutability,
      exclusionFilters: filtersToSend(values),
      encryptionType: values.encryptionType,
      kmsKey: templateKey(values),
      repositoryPolicy: values.repositoryPolicy.trim() || null,
      lifecyclePolicy: values.lifecyclePolicy.trim() || null,
      tags: toTagMap(values.tags),
    },
  };
}

/** "Pull through cache, Replication", in the order of the form. */
export function formatTemplateUses(appliedFor: readonly TemplateUse[]): string {
  return TEMPLATE_USES.filter(({ id }) => appliedFor.includes(id))
    .map(({ label }) => label)
    .join(', ');
}

export function formatTemplatePrefix(prefix: string): string {
  return isRootPrefix(prefix) ? 'Any prefix (ROOT)' : prefix;
}
