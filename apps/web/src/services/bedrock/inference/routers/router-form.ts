import type { ModelOptions, SystemInferenceProfile } from '../../bedrock-types';
import { arnResourceId, modelFamily } from '../inference-format';
import { validateDescription } from '../profiles/profile-form';

export const MAX_ROUTER_NAME_LENGTH = 64;
export const QUALITY_DIFFERENCE_STEP = 5;
export const MAX_QUALITY_DIFFERENCE = 100;
// Bedrock's pattern for prompt router names
const ROUTER_NAME_PATTERN = /^([0-9a-zA-Z][ _-]?)+$/;

export const ROUTER_NAME_CONSTRAINT =
  'Up to 64 letters, numbers, spaces, hyphens and underscores; a separator cannot follow another.';

export interface RouterFormValues {
  name: string;
  description: string;
  /** Inference profile ARNs. */
  firstModelArn: string | null;
  secondModelArn: string | null;
  fallbackModelArn: string | null;
  responseQualityDifference: number;
}

export interface RouterFormErrors {
  name: string | null;
  description: string | null;
  firstModel: string | null;
  secondModel: string | null;
  fallbackModel: string | null;
}

export const INITIAL_ROUTER_VALUES: RouterFormValues = {
  name: '',
  description: '',
  firstModelArn: null,
  secondModelArn: null,
  fallbackModelArn: null,
  responseQualityDifference: 0,
};

export function validateRouterName(name: string): string | null {
  if (!name) return 'Enter a router name.';
  if (name.length > MAX_ROUTER_NAME_LENGTH || !ROUTER_NAME_PATTERN.test(name)) {
    return ROUTER_NAME_CONSTRAINT;
  }
  return null;
}

export function validateRouterForm(values: RouterFormValues): RouterFormErrors {
  return {
    name: validateRouterName(values.name),
    description: validateDescription(values.description),
    firstModel: values.firstModelArn ? null : 'Choose a model.',
    secondModel: values.secondModelArn ? null : 'Choose a second model.',
    fallbackModel: values.fallbackModelArn ? null : 'Choose the fallback model.',
  };
}

export function hasRouterFormErrors(errors: RouterFormErrors): boolean {
  return Object.values(errors).some((error) => error !== null);
}

/**
 * The model family of the model a system profile routes to ("anthropic"), from the model id: the
 * catalog does not list every model the profiles route to.
 */
export function profileFamily(profile: SystemInferenceProfile): string | null {
  const modelArn = profile.modelArns[0];
  return modelArn ? modelFamily(arnResourceId(modelArn)) : null;
}

/** The profiles "Model 2" offers: the same family as "Model 1", without Model 1 itself. */
export function secondModelCandidates(
  options: ModelOptions | undefined,
  firstModelArn: string | null,
): SystemInferenceProfile[] {
  const profiles = options?.inferenceProfiles ?? [];
  const first = profiles.find((profile) => profile.arn === firstModelArn);
  if (!first) return [];
  const family = profileFamily(first);
  return profiles.filter(
    (profile) => profile.arn !== first.arn && profileFamily(profile) === family,
  );
}

/** Keeps the second and fallback model only while they still fit the first model. */
export function withFirstModel(
  values: RouterFormValues,
  firstModelArn: string,
  options: ModelOptions | undefined,
): RouterFormValues {
  const candidates = secondModelCandidates(options, firstModelArn);
  const secondModelArn = candidates.some((profile) => profile.arn === values.secondModelArn)
    ? values.secondModelArn
    : null;
  return withModels(values, firstModelArn, secondModelArn);
}

export function withModels(
  values: RouterFormValues,
  firstModelArn: string | null,
  secondModelArn: string | null,
): RouterFormValues {
  const chosen = [firstModelArn, secondModelArn];
  const fallbackModelArn = chosen.includes(values.fallbackModelArn)
    ? values.fallbackModelArn
    : null;
  return { ...values, firstModelArn, secondModelArn, fallbackModelArn };
}
