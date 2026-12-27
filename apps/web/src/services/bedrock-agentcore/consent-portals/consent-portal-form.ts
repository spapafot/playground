import { changedFields } from '../../../utils/changed-fields';
import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import {
  describeServiceRole,
  type ServiceRoleChoice,
  serviceRoleError,
  type WithOptionalRole,
  type WithRole,
} from '../components/service-role';
import { errorsOfEdits, storedStates } from '../components/stored-values';
import { idOfArn } from '../optimizations/optimizations-format';
import type {
  ConsentPortal,
  CreateConsentPortalInput,
  PortalIdentityProvider,
  UpdateConsentPortalInput,
} from './consent-portals-types';

/** What the emulator does not do. Shown where a user would otherwise wait for a sign-in page. */
export const PORTAL_LIMITATION =
  'The emulator serves a page for each portal with its name, status and scopes, but no user can sign in or give consent there.';

export const ROLE_NAME_PREFIX = 'AmazonBedrockAgentCoreConsentPortalRole';
export const NAME_CONSTRAINT =
  'Up to 50 characters. Use letters, numbers, hyphens (-) and underscores (_).';
export const DESCRIPTION_CONSTRAINT = 'Up to 512 characters.';

// The service's rules (docs/screens/agentcore-identity-memory.md "Emulator behaviour")
const NAME_PATTERN = /^[a-zA-Z0-9_-]{1,50}$/;
const SCOPE_PATTERN = /^[\x21\x23-\x5B\x5D-\x7E]{1,255}$/;
const PROVIDER_ARN_PATTERN =
  /^arn:[^:]+:bedrock-agentcore:[^:]+:[0-9]{12}:token-vault\/[\w-]{1,64}\/oauth2credentialprovider\/[\w-]{1,128}$/;
const MAX_DESCRIPTION_LENGTH = 512;
/** A user signs in with OpenID Connect. */
const DEFAULT_SCOPES = 'openid';

export interface ConsentPortalFormValues {
  gatewayId: string;
  name: string;
  description: string;
  credentialProviderArn: string;
  /** One per line, as a scope can have a comma. */
  scopes: string;
  audience: string;
  role: ServiceRoleChoice;
}

export type ConsentPortalFormErrors = Partial<Record<keyof ConsentPortalFormValues, string | null>>;

export function newConsentPortalValues(defaultRoleName: string): ConsentPortalFormValues {
  return {
    gatewayId: '',
    name: '',
    description: '',
    credentialProviderArn: '',
    scopes: DEFAULT_SCOPES,
    audience: '',
    role: { mode: 'new', roleName: defaultRoleName },
  };
}

export function consentPortalValues(portal: ConsentPortal): ConsentPortalFormValues {
  const { credentialProviderArn, scopes, audience } = portal.identityProvider;
  return {
    gatewayId: portal.gatewayId ?? '',
    name: portal.name,
    description: portal.description ?? '',
    credentialProviderArn,
    scopes: scopes.join('\n'),
    audience: audience ?? '',
    role: { mode: 'existing', roleArn: portal.roleArn },
  };
}

function scopeList(scopes: string): string[] {
  return scopes.split(/\s+/).filter(Boolean);
}

function nameError(name: string): string | null {
  if (!name) return 'Enter a name.';
  return NAME_PATTERN.test(name) ? null : NAME_CONSTRAINT;
}

function scopesError(text: string): string | null {
  const scopes = scopeList(text);
  if (scopes.length === 0) return 'Enter at least one scope.';
  return scopes.every((scope) => SCOPE_PATTERN.test(scope))
    ? null
    : 'Use up to 255 characters for each scope, without quotation marks, backslashes and letters with accents.';
}

export function validateConsentPortal(values: ConsentPortalFormValues): ConsentPortalFormErrors {
  return {
    gatewayId: values.gatewayId ? null : 'Choose a gateway.',
    name: nameError(values.name),
    description: values.description.length > MAX_DESCRIPTION_LENGTH ? DESCRIPTION_CONSTRAINT : null,
    credentialProviderArn: PROVIDER_ARN_PATTERN.test(values.credentialProviderArn)
      ? null
      : 'Choose an OAuth client or enter its ARN.',
    scopes: scopesError(values.scopes),
    role: serviceRoleError(values.role),
  };
}

export function hasConsentPortalErrors(errors: ConsentPortalFormErrors): boolean {
  return Object.values(errors).some(Boolean);
}

/** A value that was stored when the form was `firstOpened`, or is now (`opened`), blocks nothing. */
export function validateConsentPortalChanges(
  values: ConsentPortalFormValues,
  firstOpened: ConsentPortalFormValues,
  opened: ConsentPortalFormValues,
): ConsentPortalFormErrors {
  return errorsOfEdits(validateConsentPortal(values), values, storedStates(firstOpened, opened));
}

function toIdentityProvider(values: ConsentPortalFormValues): PortalIdentityProvider {
  const { credentialProviderArn, scopes, audience } = values;
  return { credentialProviderArn, scopes: scopeList(scopes), audience: audience.trim() || null };
}

export function toCreatePortalInput(
  values: ConsentPortalFormValues,
): WithRole<CreateConsentPortalInput> {
  const { name, description, gatewayId, role } = values;
  return {
    name,
    ...(description ? { description } : {}),
    gatewayId,
    identityProvider: toIdentityProvider(values),
    role,
  };
}

/** What the user changed since the form was opened. Null when the user changed nothing. */
export function consentPortalChanges(
  opened: ConsentPortal,
  values: ConsentPortalFormValues,
): WithOptionalRole<UpdateConsentPortalInput> | null {
  const openedValues = consentPortalValues(opened);
  const { description, role } = changedFields(openedValues, values);
  const { identityProvider } = changedFields(
    { identityProvider: toIdentityProvider(openedValues) },
    { identityProvider: toIdentityProvider(values) },
  );
  if (description === undefined && !identityProvider && !role) return null;
  return {
    ...(description !== undefined ? { description } : {}),
    ...(identityProvider ? { identityProvider } : {}),
    ...(role ? { role } : {}),
    loaded: {
      ...(description !== undefined ? { description: opened.description } : {}),
      ...(identityProvider ? { identityProvider: opened.identityProvider } : {}),
      ...(role ? { roleArn: opened.roleArn } : {}),
    },
  };
}

/** The scopes and the audience belong to the provider, and the service takes all three at once. */
const IDENTITY_PROVIDER_FIELDS = ['credentialProviderArn', 'scopes', 'audience'] as const;

/** The user's changes on top of a portal that was changed elsewhere while the form was open. */
export function reapplyPortalEdits(
  opened: ConsentPortalFormValues,
  current: ConsentPortalFormValues,
  reopened: ConsentPortalFormValues,
): ConsentPortalFormValues {
  return reapplyFields(opened, current, reopened, [IDENTITY_PROVIDER_FIELDS]);
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeConsentPortal(values: ConsentPortalFormValues): FieldTexts {
  return {
    Description: values.description,
    'IdP credential provider': idOfArn(values.credentialProviderArn),
    Scopes: scopeList(values.scopes).join(', '),
    Audience: values.audience,
    'Service role': describeServiceRole(values.role),
  };
}
