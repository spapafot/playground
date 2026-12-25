import type { AmbiguousRoleResolution, ClaimMapping, RuleMatchType } from './identity-pool-types';
import type { RoleSettingsValues } from './provider-form';

/** The labels of the forms, which the provider's page shows as well. */
export const ROLE_SELECTION_LABELS: Record<RoleSettingsValues['selection'], string> = {
  Default: 'Use default authenticated role',
  Rules: 'Choose role with rules',
  Token: 'Choose role with preferred_role claim in tokens',
};

export const ROLE_RESOLUTION_LABELS: Record<AmbiguousRoleResolution, string> = {
  AuthenticatedRole: 'Use default authenticated role',
  Deny: 'Deny request',
};

export const MATCH_TYPE_LABELS: Record<RuleMatchType, string> = {
  Equals: 'Equals',
  Contains: 'Contains',
  StartsWith: 'Starts With',
  NotEqual: 'Not Equal',
};

export const CLAIM_MAPPING_LABELS: Record<ClaimMapping['mode'], string> = {
  inactive: 'Inactive',
  default: 'Use default mappings',
  custom: 'Use custom mappings',
};

/** What Cognito maps by default: tag key to claim. */
export const DEFAULT_CLAIM_MAPPING = [
  { tagKey: 'username', claim: 'sub' },
  { tagKey: 'client', claim: 'aud' },
];
