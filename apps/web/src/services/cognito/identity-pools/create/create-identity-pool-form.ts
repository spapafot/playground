import { toTagMap, type TagDraft, validateTags } from '../../../../utils/tags';
import type { CreateIdentityPoolInput, ProviderKind } from '../identity-pool-types';
import { validateIdentityPoolName } from '../identity-pool-name';
import {
  emptyProviderValues,
  hasErrors,
  type ProviderValues,
  toProviderInput,
  validateProvider,
} from '../provider-form';
import { PROVIDER_SOURCES } from '../provider-sources';
import { isRoleValid, NEW_DEFAULT_ROLE, type RoleValues, toRoleChoice } from '../role-form';

export type StepId = 'trust' | 'permissions' | 'providers' | 'properties' | 'review';

export interface ProviderDraft {
  isSkipped: boolean;
  values: ProviderValues;
}

export interface CreateIdentityPoolValues {
  hasAuthenticatedAccess: boolean;
  hasGuestAccess: boolean;
  sources: ProviderKind[];
  authenticatedRole: RoleValues;
  guestRole: RoleValues;
  /** One draft for every source, so a source that is cleared and chosen again keeps its fields. */
  providers: Record<ProviderKind, ProviderDraft>;
  name: string;
  allowClassicFlow: boolean;
  tags: TagDraft[];
}

export interface TrustErrors {
  userAccess?: string;
  sources?: string;
}

export function initialValues(): CreateIdentityPoolValues {
  return {
    hasAuthenticatedAccess: true,
    hasGuestAccess: false,
    sources: [],
    authenticatedRole: NEW_DEFAULT_ROLE,
    guestRole: NEW_DEFAULT_ROLE,
    providers: Object.fromEntries(
      PROVIDER_SOURCES.map(({ kind }) => [
        kind,
        { isSkipped: false, values: emptyProviderValues() },
      ]),
    ) as Record<ProviderKind, ProviderDraft>,
    name: '',
    allowClassicFlow: false,
    tags: [],
  };
}

/** The chosen sources in the console's order; none without authenticated access. */
export function chosenSources(values: CreateIdentityPoolValues): ProviderKind[] {
  if (!values.hasAuthenticatedAccess) return [];
  return PROVIDER_SOURCES.map(({ kind }) => kind).filter((kind) => values.sources.includes(kind));
}

/** A pool for guests only has no identity providers to connect. */
export function stepIds(values: CreateIdentityPoolValues): StepId[] {
  return values.hasAuthenticatedAccess
    ? ['trust', 'permissions', 'providers', 'properties', 'review']
    : ['trust', 'permissions', 'properties', 'review'];
}

export function validateTrust(values: CreateIdentityPoolValues): TrustErrors {
  if (!values.hasAuthenticatedAccess && !values.hasGuestAccess) {
    return { userAccess: 'Choose at least one type of user access' };
  }
  return values.hasAuthenticatedAccess && values.sources.length === 0
    ? { sources: 'Choose at least one identity source' }
    : {};
}

export function isStepValid(step: StepId, values: CreateIdentityPoolValues): boolean {
  switch (step) {
    case 'trust':
      return Object.keys(validateTrust(values)).length === 0;
    case 'permissions':
      return (
        (!values.hasAuthenticatedAccess || isRoleValid(values.authenticatedRole)) &&
        (!values.hasGuestAccess || isRoleValid(values.guestRole)) &&
        !hasSameNewRole(values)
      );
    case 'providers':
      return chosenSources(values).every((kind) => {
        const draft = values.providers[kind];
        return draft.isSkipped || !hasErrors(validateProvider(kind, draft.values));
      });
    case 'properties':
      return (
        validateIdentityPoolName(values.name) === undefined &&
        validateTags(values.tags).every((message) => message === null)
      );
    case 'review':
      return true;
  }
}

/** IAM would refuse the second of two roles with one name, which it compares without case. */
export function hasSameNewRole(values: CreateIdentityPoolValues): boolean {
  const { authenticatedRole, guestRole } = values;
  return (
    values.hasAuthenticatedAccess &&
    values.hasGuestAccess &&
    authenticatedRole.mode === 'new' &&
    guestRole.mode === 'new' &&
    guestRole.roleName.trim() !== '' &&
    authenticatedRole.roleName.trim().toLowerCase() === guestRole.roleName.trim().toLowerCase()
  );
}

export function toCreateInput(values: CreateIdentityPoolValues): CreateIdentityPoolInput {
  return {
    name: values.name.trim(),
    allowUnauthenticatedIdentities: values.hasGuestAccess,
    allowClassicFlow: values.allowClassicFlow,
    ...(values.hasAuthenticatedAccess
      ? { authenticatedRole: toRoleChoice(values.authenticatedRole) }
      : {}),
    ...(values.hasGuestAccess ? { unauthenticatedRole: toRoleChoice(values.guestRole) } : {}),
    providers: chosenSources(values)
      .filter((kind) => !values.providers[kind].isSkipped)
      .map((kind) => toProviderInput(kind, values.providers[kind].values)),
    tags: toTagMap(values.tags),
  };
}
