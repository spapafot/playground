import type { Architecture, ExecutionRoleInput } from '../lambda-types';
import { NO_VPC, type VpcSelection } from '../settings/vpc-selection';
import type { CreateCapacityProviderInput } from './capacity-providers-api';
import { DEFAULT_SCALING, toScaling, type ScalingDraft } from './scaling-form';

const NAME_PATTERN = /^[a-zA-Z0-9-_]{1,140}$/;
const INSTANCE_TYPE_PATTERN = /^[a-z0-9*][a-z0-9.*-]+$/;

export type InstanceTypeRule = 'any' | 'allowed' | 'excluded';

/** The fields of "Create capacity provider" besides the tags and the scaling. */
export interface ProviderDraft {
  name: string;
  vpc: VpcSelection;
  usesExistingRole: boolean;
  roleArn: string;
  architecture: Architecture;
  instanceTypeRule: InstanceTypeRule;
  /** Separated by commas or spaces. */
  instanceTypes: string;
  scaling: ScalingDraft;
  usesCustomKey: boolean;
  kmsKeyArn: string;
}

export interface ProviderErrors {
  name?: string;
  vpcId?: string;
  roleArn?: string;
  instanceTypes?: string;
  kmsKeyArn?: string;
}

export const NEW_PROVIDER: ProviderDraft = {
  name: '',
  vpc: NO_VPC,
  usesExistingRole: false,
  roleArn: '',
  architecture: 'x86_64',
  instanceTypeRule: 'any',
  instanceTypes: '',
  scaling: DEFAULT_SCALING,
  usesCustomKey: false,
  kmsKeyArn: '',
};

function parseInstanceTypes(text: string): string[] {
  return text.split(/[\s,]+/).filter(Boolean);
}

function validateInstanceTypes(draft: ProviderDraft): string | undefined {
  if (draft.instanceTypeRule === 'any') return undefined;
  const types = parseInstanceTypes(draft.instanceTypes);
  if (types.length === 0) return 'Enter at least one instance type.';
  const invalid = types.find((type) => !INSTANCE_TYPE_PATTERN.test(type));
  return invalid ? `"${invalid}" is not an instance type.` : undefined;
}

export function validateProvider(draft: ProviderDraft): ProviderErrors {
  return {
    name: NAME_PATTERN.test(draft.name)
      ? undefined
      : 'Enter a name of 1 to 140 letters, numbers, hyphens and underscores.',
    vpcId: draft.vpc.vpcId ? undefined : 'Choose a VPC.',
    roleArn: draft.usesExistingRole && !draft.roleArn ? 'Choose a role.' : undefined,
    instanceTypes: validateInstanceTypes(draft),
    kmsKeyArn: draft.usesCustomKey && !draft.kmsKeyArn ? 'Choose an AWS KMS key.' : undefined,
  };
}

export function toCreateInput(
  draft: ProviderDraft,
  tags: Record<string, string>,
): CreateCapacityProviderInput {
  const types = parseInstanceTypes(draft.instanceTypes);
  const operatorRole: ExecutionRoleInput = draft.usesExistingRole
    ? { type: 'existing', roleArn: draft.roleArn }
    : { type: 'create' };
  return {
    name: draft.name,
    subnetIds: draft.vpc.subnetIds,
    securityGroupIds: draft.vpc.securityGroupIds,
    operatorRole,
    architecture: draft.architecture,
    allowedInstanceTypes: draft.instanceTypeRule === 'allowed' ? types : [],
    excludedInstanceTypes: draft.instanceTypeRule === 'excluded' ? types : [],
    ...toScaling(draft.scaling),
    kmsKeyArn: draft.usesCustomKey ? draft.kmsKeyArn : undefined,
    tags,
  };
}
