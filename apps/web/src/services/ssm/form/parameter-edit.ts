import { isSameValue } from '../../../utils/changed-fields';
import { errorsOfChanges, type FieldTexts } from '../../../utils/edited-form';
import { TEXT_DATA_TYPE } from '../data-types';
import {
  type PoliciesDraft,
  describePolicy,
  toAwsPolicies,
  toPoliciesDraft,
  validatePolicies,
} from '../parameter-policies';
import {
  type ParameterErrors,
  type ParameterSettings,
  validateSettings,
} from '../parameter-validation';
import type { ParameterEditState } from '../ssm-queries';
import {
  type AwsParameterPolicy,
  type ParameterChanges,
  PARAMETER_TYPES,
  type ParameterType,
} from '../ssm-types';

export function parameterTypeOf({ parameter }: ParameterEditState): ParameterType {
  return PARAMETER_TYPES.find((type) => type === parameter.type) ?? 'String';
}

export function toEditedSettings({ parameter, value }: ParameterEditState): ParameterSettings {
  return {
    description: parameter.description,
    tier: parameter.tier === 'Advanced' ? 'Advanced' : 'Standard',
    dataType: parameter.dataType ?? TEXT_DATA_TYPE,
    keyId: parameter.keyId ?? '',
    value,
    allowedPattern: parameter.allowedPattern ?? '',
    policies: toPoliciesDraft(parameter.policies),
  };
}

function awsPoliciesOf({ tier, policies }: ParameterSettings): AwsParameterPolicy[] | null {
  if (!policies) return null;
  return tier === 'Advanced' ? toAwsPolicies(policies) : [];
}

/** Only what the user changed, or null for nothing. Everything else stays as it is stored. */
export function toParameterChanges(
  opened: ParameterSettings,
  edited: ParameterSettings,
): ParameterChanges | null {
  const policies = awsPoliciesOf(edited);
  const changes: ParameterChanges = {
    ...(edited.description !== opened.description && { description: edited.description }),
    ...(edited.tier !== opened.tier && { tier: edited.tier }),
    ...(edited.dataType !== opened.dataType && { dataType: edited.dataType }),
    ...(edited.keyId !== opened.keyId && { keyId: edited.keyId.trim() }),
    ...(edited.value !== opened.value && { value: edited.value }),
    ...(edited.allowedPattern !== opened.allowedPattern && {
      allowedPattern: edited.allowedPattern,
    }),
    ...(policies && !isSameValue(policies, awsPoliciesOf(opened)) && { policies }),
  };
  return Object.keys(changes).length > 0 ? changes : null;
}

/** Errors of stored settings that the user left alone do not block another change. */
export function validateEdit(
  opened: ParameterSettings,
  edited: ParameterSettings,
  type: ParameterType,
): ParameterErrors {
  const all = validateSettings(edited, type);
  return {
    ...errorsOfChanges(all, edited, opened, {
      value: ['value', 'dataType', 'tier'],
      dataType: ['dataType', 'tier'],
      policies: ['policies', 'tier'],
    }),
    // Also without a change: a value that could not be decrypted has to be entered again
    ...(edited.value === '' && { value: all.value }),
  };
}

function describePolicies(policies: PoliciesDraft | null): string {
  // Half-typed policies have no text yet
  if (!policies || validatePolicies(policies)) return '';
  return toAwsPolicies(policies)
    .map((policy) =>
      describePolicy({ type: policy.Type, text: JSON.stringify(policy), status: null }),
    )
    .join('. ');
}

/** For the alert after a change elsewhere. */
export function describeEdit(settings: ParameterSettings): FieldTexts {
  return {
    Description: settings.description,
    Tier: settings.tier,
    'Data type': settings.dataType,
    'KMS Key ID': settings.keyId,
    Value: settings.value,
    'Allowed pattern': settings.allowedPattern,
    'Parameter policies': describePolicies(settings.policies),
  };
}
