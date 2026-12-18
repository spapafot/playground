import { toTagMap, type TagDraft } from '../../../utils/tags';
import { validateLambdaTags } from '../lambda-tags';
import {
  DEFAULT_RUNTIME,
  FUNCTION_NAME_PATTERN,
  isPythonRuntime,
  MAX_FUNCTION_NAME_LENGTH,
} from '../lambda-format';
import type { CreateFunctionInput, FunctionUrlInput } from '../lambda-types';
import {
  NO_VPC,
  toVpcInput,
  validateVpcSelection,
  type VpcSelection,
  type VpcSelectionErrors,
} from '../settings/vpc-selection';
import {
  DEFAULT_DURABLE,
  toDurableSettings,
  validateDurable,
  type DurableDraft,
  type DurableErrors,
} from './durable-form';

export const NAME_CONSTRAINT =
  'Function name must be 1 to 64 characters, must be unique to the Region, and can’t include spaces. Valid characters are a-z, A-Z, 0-9, hyphens (-), and underscores (_).';

export type Intent = 'authorFromScratch' | 'blueprint';

/** The toggles of "Custom settings". */
export type SettingId =
  | 'durable'
  | 'capacityProvider'
  | 'arm64'
  | 'customRole'
  | 'functionUrl'
  | 'tenantIsolation'
  | 'vpc'
  | 'codeSigning'
  | 'kms'
  | 'tags';

export interface FunctionDraft {
  intent: Intent;
  blueprintId: string;
  functionName: string;
  runtime: string;
  enabledSettings: SettingId[];
  roleArn: string;
  durable: DurableDraft;
  capacityProviderArn: string;
  functionUrl: Required<FunctionUrlInput>;
  vpc: VpcSelection;
  codeSigningConfigArn: string;
  kmsKeyArn: string;
  tags: TagDraft[];
}

export interface FunctionErrors {
  functionName?: string;
  blueprintId?: string;
  roleArn?: string;
  durable: DurableErrors;
  capacityProviderArn?: string;
  vpc: VpcSelectionErrors;
  codeSigningConfigArn?: string;
  kmsKeyArn?: string;
  tags: (string | null)[];
}

export const NO_ERRORS: FunctionErrors = { durable: {}, vpc: {}, tags: [] };

export const NEW_FUNCTION: FunctionDraft = {
  intent: 'authorFromScratch',
  blueprintId: '',
  functionName: '',
  runtime: DEFAULT_RUNTIME,
  enabledSettings: [],
  roleArn: '',
  durable: DEFAULT_DURABLE,
  capacityProviderArn: '',
  functionUrl: { authType: 'AWS_IAM', invokeMode: 'BUFFERED', cors: null },
  vpc: NO_VPC,
  codeSigningConfigArn: '',
  kmsKeyArn: '',
  tags: [],
};

/** Why a setting cannot be used with the rest of the form; undefined when it can. */
export function blockedReason(draft: FunctionDraft, setting: SettingId): string | undefined {
  const isOn = (other: SettingId) => draft.enabledSettings.includes(other);
  switch (setting) {
    case 'durable':
      if (draft.intent === 'blueprint') return 'Not available for a blueprint.';
      if (!isPythonRuntime(draft.runtime)) {
        return 'Choose a Python runtime. The emulator has no durable execution SDK for Node.js.';
      }
      return undefined;
    case 'functionUrl':
      return isOn('tenantIsolation') ? 'Not available with tenant isolation mode.' : undefined;
    case 'tenantIsolation':
      return isOn('functionUrl') ? 'Not available with a function URL.' : undefined;
    case 'vpc':
      return isOn('capacityProvider')
        ? 'The function uses the VPC of its capacity provider.'
        : undefined;
    case 'capacityProvider':
      return isOn('vpc') ? 'Not available with a VPC of the function.' : undefined;
    default:
      return undefined;
  }
}

export function isSettingOn(draft: FunctionDraft, setting: SettingId): boolean {
  return draft.enabledSettings.includes(setting) && blockedReason(draft, setting) === undefined;
}

function validateFunctionName(name: string): string | undefined {
  if (!name) return 'Enter a function name.';
  if (name.length > MAX_FUNCTION_NAME_LENGTH || !FUNCTION_NAME_PATTERN.test(name)) {
    return NAME_CONSTRAINT;
  }
  return undefined;
}

function validateVpc(vpc: VpcSelection): VpcSelectionErrors {
  return vpc.vpcId ? validateVpcSelection(vpc) : { vpcId: 'Choose a VPC.' };
}

export function validateFunction(draft: FunctionDraft): FunctionErrors {
  const requiredWhenOn = (setting: SettingId, value: string, message: string) =>
    isSettingOn(draft, setting) && !value ? message : undefined;
  return {
    functionName: validateFunctionName(draft.functionName),
    blueprintId:
      draft.intent === 'blueprint' && !draft.blueprintId ? 'Choose a blueprint.' : undefined,
    roleArn: requiredWhenOn('customRole', draft.roleArn, 'Choose a role.'),
    durable: isSettingOn(draft, 'durable') ? validateDurable(draft.durable) : {},
    capacityProviderArn: requiredWhenOn(
      'capacityProvider',
      draft.capacityProviderArn,
      'Choose a capacity provider.',
    ),
    vpc: isSettingOn(draft, 'vpc') ? validateVpc(draft.vpc) : {},
    codeSigningConfigArn: requiredWhenOn(
      'codeSigning',
      draft.codeSigningConfigArn,
      'Choose a code signing configuration.',
    ),
    kmsKeyArn: requiredWhenOn('kms', draft.kmsKeyArn, 'Choose an AWS KMS key.'),
    tags: isSettingOn(draft, 'tags') ? validateLambdaTags(draft.tags) : [],
  };
}

export function isFunctionValid({ durable, vpc, tags, ...fields }: FunctionErrors): boolean {
  return [fields, durable, vpc, tags].every((errors) =>
    Object.values(errors).every((error) => error === undefined || error === null),
  );
}

/** The create request; a setting that is off is left out. */
export function toCreateFunctionInput(draft: FunctionDraft): CreateFunctionInput {
  const whenOn = <Value>(setting: SettingId, value: Value): Value | undefined =>
    isSettingOn(draft, setting) ? value : undefined;
  return {
    functionName: draft.functionName,
    runtime: draft.runtime,
    architecture: isSettingOn(draft, 'arm64') ? 'arm64' : 'x86_64',
    executionRole: isSettingOn(draft, 'customRole')
      ? { type: 'existing', roleArn: draft.roleArn }
      : { type: 'create' },
    blueprintId: draft.intent === 'blueprint' ? draft.blueprintId : undefined,
    durable: whenOn('durable', toDurableSettings(draft.durable)),
    capacityProviderArn: whenOn('capacityProvider', draft.capacityProviderArn),
    functionUrl: whenOn('functionUrl', draft.functionUrl),
    isTenantIsolated: whenOn('tenantIsolation', true),
    vpc: whenOn('vpc', toVpcInput(draft.vpc) ?? undefined),
    codeSigningConfigArn: whenOn('codeSigning', draft.codeSigningConfigArn),
    sourceKmsKeyArn: whenOn('kms', draft.kmsKeyArn),
    tags: whenOn('tags', toTagMap(draft.tags)),
  };
}
