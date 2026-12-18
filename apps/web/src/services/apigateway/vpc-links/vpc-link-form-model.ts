import { type TagDraft, toTagMap, validateTags } from '../../../utils/tags';
import type {
  CreateHttpVpcLinkInput,
  CreateRestVpcLinkInput,
  VpcLinkKind,
} from './vpc-links-types';

const MAX_NAME_LENGTH = 128;
const MAX_DESCRIPTION_LENGTH = 1024;

export interface VpcLinkFormValues {
  kind: VpcLinkKind;
  name: string;
  description: string;
  targetArn: string | null;
  subnetIds: string[];
  securityGroupIds: string[];
  tags: TagDraft[];
}

export interface VpcLinkFormErrors {
  name?: string;
  description?: string;
  targetArn?: string;
  subnetIds?: string;
  tags: (string | null)[];
}

export function createDefaultVpcLinkValues(): VpcLinkFormValues {
  return {
    kind: 'rest',
    name: '',
    description: '',
    targetArn: null,
    subnetIds: [],
    securityGroupIds: [],
    tags: [],
  };
}

export function validateVpcLinkName(name: string, takenNames: string[]): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a name.';
  if (trimmed.length > MAX_NAME_LENGTH) {
    return `The name can have up to ${MAX_NAME_LENGTH} characters.`;
  }
  return takenNames.includes(trimmed) ? `A VPC link named ${trimmed} already exists.` : undefined;
}

export function validateVpcLinkDescription(description: string): string | undefined {
  return description.length > MAX_DESCRIPTION_LENGTH
    ? `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
    : undefined;
}

export function validateVpcLink(
  values: VpcLinkFormValues,
  takenNames: string[],
): VpcLinkFormErrors {
  const errors: VpcLinkFormErrors = {
    name: validateVpcLinkName(values.name, takenNames),
    tags: validateTags(values.tags),
  };
  if (values.kind === 'rest') {
    errors.description = validateVpcLinkDescription(values.description);
    if (!values.targetArn) errors.targetArn = 'Choose a network load balancer.';
  } else if (values.subnetIds.length === 0) {
    errors.subnetIds = 'Choose at least one subnet.';
  }
  return errors;
}

export function hasVpcLinkErrors(errors: VpcLinkFormErrors): boolean {
  const { tags, ...fields } = errors;
  return Object.values(fields).some(Boolean) || tags.some(Boolean);
}

export function buildRestVpcLinkInput(values: VpcLinkFormValues): CreateRestVpcLinkInput {
  return {
    name: values.name.trim(),
    description: values.description,
    targetArns: values.targetArn ? [values.targetArn] : [],
    tags: toTagMap(values.tags),
  };
}

export function buildHttpVpcLinkInput(values: VpcLinkFormValues): CreateHttpVpcLinkInput {
  return {
    name: values.name.trim(),
    subnetIds: values.subnetIds,
    securityGroupIds: values.securityGroupIds,
    tags: toTagMap(values.tags),
  };
}
