import { changesSince } from '../../changes-since';
import type { SchemaAttribute } from '../../cognito-types';
import { errorsOfChanges } from '../../errors-of-changes';
import type {
  IdentityProviderChanges,
  IdentityProviderDetail,
  IdentityProviderInput,
  ProviderType,
} from '../providers-types';
import { isNamedProviderType, providerAttributeLabel } from './provider-options';

export type MetadataSource = 'file' | 'url';
export type OidcSetupMethod = 'issuer' | 'manual';
export type AttributeRequestMethod = 'GET' | 'POST';

export interface AttributeMappingRow {
  userPoolAttribute: string;
  providerAttribute: string;
}

export interface ProviderFormState {
  providerType: ProviderType;
  /** SAML and OIDC only; social providers are named after their type. */
  providerName: string;
  /** Apple's Services ID. */
  clientId: string;
  clientSecret: string;
  authorizeScopes: string;
  teamId: string;
  keyId: string;
  privateKey: string;
  attributesRequestMethod: AttributeRequestMethod;
  setupMethod: OidcSetupMethod;
  issuerUrl: string;
  authorizeUrl: string;
  tokenUrl: string;
  attributesUrl: string;
  jwksUri: string;
  metadataSource: MetadataSource;
  metadataFile: string;
  metadataUrl: string;
  identifiers: string[];
  mappings: AttributeMappingRow[];
  /** The provider attribute Cognito maps to the user name; kept on save, shown read-only. */
  usernameMapping: string | null;
}

interface MappingErrors {
  userPoolAttribute?: string;
  providerAttribute?: string;
}

export interface ProviderFormErrors {
  providerName?: string;
  clientId?: string;
  clientSecret?: string;
  authorizeScopes?: string;
  teamId?: string;
  keyId?: string;
  privateKey?: string;
  issuerUrl?: string;
  authorizeUrl?: string;
  tokenUrl?: string;
  attributesUrl?: string;
  jwksUri?: string;
  metadataFile?: string;
  metadataUrl?: string;
  identifiers: (string | undefined)[];
  mappings: MappingErrors[];
}

export const NO_FORM_ERRORS: ProviderFormErrors = { identifiers: [], mappings: [] };

/** The console's scope defaults; Facebook separates scopes with commas, the others with spaces. */
export const DEFAULT_SCOPES: Record<ProviderType, string> = {
  Google: 'profile email openid',
  Facebook: 'public_profile,email',
  LoginWithAmazon: 'profile',
  SignInWithApple: 'email name',
  OIDC: 'openid',
  SAML: '',
};

export const USERNAME_ATTRIBUTE = 'username';
export const MAX_IDENTIFIERS = 50;
const MAX_IDENTIFIER_LENGTH = 40;
const MAX_PROVIDER_ATTRIBUTE_LENGTH = 131;
// Cognito's own rule ([^_\p{Z}][\p{L}\p{M}\p{S}\p{N}\p{P}][^_\p{Z}]+, at most 32), stated simply
const PROVIDER_NAME_PATTERN = /^[^\s\p{Z}\p{C}_]{3,32}$/u;
const IDENTIFIER_PATTERN = /^[\w\s+=.@-]+$/;
const HTTPS_URL_PATTERN = /^https:\/\/\S+$/;
/** Attributes Cognito sets itself; a provider cannot map to them. */
const UNMAPPABLE_ATTRIBUTES = new Set(['sub']);

export const PROVIDER_NAME_CONSTRAINT = '3-32 characters, without spaces or underscores.';
export const IDENTIFIER_CONSTRAINT =
  'Up to 40 letters, numbers, spaces and + = . @ - for each identifier.';
const HTTPS_URL_ERROR = 'Enter a URL that starts with https://.';

export function initialFormState(providerType: ProviderType = 'Google'): ProviderFormState {
  return {
    providerType,
    providerName: '',
    clientId: '',
    clientSecret: '',
    authorizeScopes: DEFAULT_SCOPES[providerType],
    teamId: '',
    keyId: '',
    privateKey: '',
    attributesRequestMethod: 'GET',
    setupMethod: 'issuer',
    issuerUrl: '',
    authorizeUrl: '',
    tokenUrl: '',
    attributesUrl: '',
    jwksUri: '',
    metadataSource: 'file',
    metadataFile: '',
    metadataUrl: '',
    identifiers: [],
    mappings: [],
    usernameMapping: null,
  };
}

const OIDC_ENDPOINT_KEYS = ['authorize_url', 'token_url', 'attributes_url', 'jwks_uri'];

/** The edit form's starting point, read from the stored provider. */
export function fromIdentityProvider(
  provider: IdentityProviderDetail,
  providerType: ProviderType,
): ProviderFormState {
  const details = provider.providerDetails;
  const value = (key: string): string => details[key] ?? '';
  const hasEndpoints = OIDC_ENDPOINT_KEYS.some((key) => details[key] !== undefined);
  return {
    ...initialFormState(providerType),
    providerName: provider.providerName,
    clientId: value('client_id'),
    clientSecret: value('client_secret'),
    authorizeScopes: value('authorize_scopes'),
    teamId: value('team_id'),
    keyId: value('key_id'),
    privateKey: value('private_key'),
    attributesRequestMethod: details.attributes_request_method === 'POST' ? 'POST' : 'GET',
    setupMethod: hasEndpoints ? 'manual' : 'issuer',
    issuerUrl: value('oidc_issuer'),
    authorizeUrl: value('authorize_url'),
    tokenUrl: value('token_url'),
    attributesUrl: value('attributes_url'),
    jwksUri: value('jwks_uri'),
    metadataSource: details.MetadataURL !== undefined ? 'url' : 'file',
    metadataFile: value('MetadataFile'),
    metadataUrl: value('MetadataURL'),
    identifiers: provider.idpIdentifiers,
    mappings: Object.entries(provider.attributeMapping)
      .filter(([attribute]) => attribute !== USERNAME_ATTRIBUTE)
      .map(([userPoolAttribute, providerAttribute]) => ({ userPoolAttribute, providerAttribute })),
    usernameMapping: provider.attributeMapping[USERNAME_ATTRIBUTE] ?? null,
  };
}

/** User pool attributes a provider can fill: the mutable ones, standard and custom. */
export function mappableAttributes(schemaAttributes: SchemaAttribute[]): string[] {
  return schemaAttributes
    .filter((attribute) => attribute.mutable && !UNMAPPABLE_ATTRIBUTES.has(attribute.name))
    .map((attribute) => attribute.name);
}

function required(value: string, message: string): string | undefined {
  return value.trim() ? undefined : message;
}

function httpsUrl(value: string, missingMessage: string): string | undefined {
  const text = value.trim();
  if (!text) return missingMessage;
  return HTTPS_URL_PATTERN.test(text) ? undefined : HTTPS_URL_ERROR;
}

function validateName(state: ProviderFormState): string | undefined {
  if (!isNamedProviderType(state.providerType)) return undefined;
  const name = state.providerName.trim();
  if (!name) return 'Enter a provider name.';
  return PROVIDER_NAME_PATTERN.test(name)
    ? undefined
    : 'Use 3-32 characters without spaces or underscores.';
}

function validateIdentifiers(identifiers: string[]): (string | undefined)[] {
  const seen = new Set<string>();
  return identifiers.map((identifier) => {
    const text = identifier.trim();
    if (!text) return 'Enter an identifier.';
    if (text.length > MAX_IDENTIFIER_LENGTH || !IDENTIFIER_PATTERN.test(text)) {
      return 'Use up to 40 letters, numbers, spaces and + = . @ -';
    }
    if (seen.has(text)) return 'Each identifier can be added once.';
    seen.add(text);
    return undefined;
  });
}

function validateMappings(state: ProviderFormState): MappingErrors[] {
  const seen = new Set<string>();
  return state.mappings.map((row) => {
    const errors: MappingErrors = {};
    if (!row.userPoolAttribute) {
      errors.userPoolAttribute = 'Choose a user pool attribute.';
    } else if (seen.has(row.userPoolAttribute)) {
      errors.userPoolAttribute = 'Each user pool attribute can be mapped once.';
    }
    seen.add(row.userPoolAttribute);
    const providerAttribute = row.providerAttribute.trim();
    if (!providerAttribute) {
      errors.providerAttribute = `Enter the ${providerAttributeLabel(state.providerType)}.`;
    } else if (providerAttribute.length > MAX_PROVIDER_ATTRIBUTE_LENGTH) {
      errors.providerAttribute = `Use at most ${MAX_PROVIDER_ATTRIBUTE_LENGTH} characters.`;
    }
    return errors;
  });
}

function validateDetails(state: ProviderFormState): Partial<ProviderFormErrors> {
  switch (state.providerType) {
    case 'Google':
    case 'Facebook':
    case 'LoginWithAmazon':
      return {
        clientId: required(state.clientId, 'Enter a client ID.'),
        clientSecret: required(state.clientSecret, 'Enter a client secret.'),
        authorizeScopes: required(state.authorizeScopes, 'Enter at least one scope.'),
      };
    case 'SignInWithApple':
      return {
        clientId: required(state.clientId, 'Enter a Services ID.'),
        teamId: required(state.teamId, 'Enter a team ID.'),
        keyId: required(state.keyId, 'Enter a key ID.'),
        privateKey: required(state.privateKey, 'Enter the private key.'),
        authorizeScopes: required(state.authorizeScopes, 'Enter at least one scope.'),
      };
    case 'OIDC':
      return {
        clientId: required(state.clientId, 'Enter a client ID.'),
        clientSecret: required(state.clientSecret, 'Enter a client secret.'),
        authorizeScopes: required(state.authorizeScopes, 'Enter at least one scope.'),
        issuerUrl: httpsUrl(state.issuerUrl, 'Enter the issuer URL.'),
        ...(state.setupMethod === 'manual'
          ? {
              authorizeUrl: httpsUrl(state.authorizeUrl, 'Enter the authorization endpoint.'),
              tokenUrl: httpsUrl(state.tokenUrl, 'Enter the token endpoint.'),
              attributesUrl: httpsUrl(state.attributesUrl, 'Enter the UserInfo endpoint.'),
              jwksUri: httpsUrl(state.jwksUri, 'Enter the jwks_uri endpoint.'),
            }
          : {}),
      };
    case 'SAML':
      return state.metadataSource === 'file'
        ? {
            metadataFile: required(
              state.metadataFile,
              'Choose a metadata document or paste its contents.',
            ),
          }
        : { metadataUrl: httpsUrl(state.metadataUrl, 'Enter the metadata document endpoint URL.') };
  }
}

export function validateProviderForm(state: ProviderFormState): ProviderFormErrors {
  return {
    providerName: validateName(state),
    ...validateDetails(state),
    identifiers: isNamedProviderType(state.providerType)
      ? validateIdentifiers(state.identifiers)
      : [],
    mappings: validateMappings(state),
  };
}

/** The errors in what the user changed. Stored settings must not block another change. */
export function validateProviderChanges(
  opened: ProviderFormState,
  edited: ProviderFormState,
): ProviderFormErrors {
  const { identifiers, mappings, ...fields } = validateProviderForm(edited);
  // Another way to set the provider up needs its fields, also those that are still empty
  const hasSameSetup =
    opened.setupMethod === edited.setupMethod && opened.metadataSource === edited.metadataSource;
  const openedMappings = new Map(
    opened.mappings.map((row) => [row.userPoolAttribute, row.providerAttribute]),
  );
  return {
    ...(hasSameSetup ? errorsOfChanges(fields, { ...opened }, { ...edited }) : fields),
    identifiers: identifiers.map((error, index) =>
      opened.identifiers.includes(edited.identifiers[index] ?? '') ? undefined : error,
    ),
    mappings: mappings.map((errors, index) => {
      const row = edited.mappings[index];
      const isStored =
        row !== undefined && openedMappings.get(row.userPoolAttribute) === row.providerAttribute;
      return isStored ? { ...errors, providerAttribute: undefined } : errors;
    }),
  };
}

export function hasProviderFormErrors(errors: ProviderFormErrors): boolean {
  const { identifiers, mappings, ...fields } = errors;
  return (
    Object.values(fields).some(Boolean) ||
    identifiers.some(Boolean) ||
    mappings.some((row) => Boolean(row.userPoolAttribute ?? row.providerAttribute))
  );
}

/** Cognito's ProviderDetails for the chosen type, with the form's values trimmed. */
export function toProviderDetails(state: ProviderFormState): Record<string, string> {
  const trimmed = (value: string) => value.trim();
  switch (state.providerType) {
    case 'Google':
    case 'Facebook':
    case 'LoginWithAmazon':
      return {
        client_id: trimmed(state.clientId),
        client_secret: trimmed(state.clientSecret),
        authorize_scopes: trimmed(state.authorizeScopes),
      };
    case 'SignInWithApple':
      return {
        client_id: trimmed(state.clientId),
        team_id: trimmed(state.teamId),
        key_id: trimmed(state.keyId),
        private_key: trimmed(state.privateKey),
        authorize_scopes: trimmed(state.authorizeScopes),
      };
    case 'OIDC':
      return {
        client_id: trimmed(state.clientId),
        client_secret: trimmed(state.clientSecret),
        authorize_scopes: trimmed(state.authorizeScopes),
        attributes_request_method: state.attributesRequestMethod,
        oidc_issuer: trimmed(state.issuerUrl),
        ...(state.setupMethod === 'manual'
          ? {
              authorize_url: trimmed(state.authorizeUrl),
              token_url: trimmed(state.tokenUrl),
              attributes_url: trimmed(state.attributesUrl),
              jwks_uri: trimmed(state.jwksUri),
            }
          : {}),
      };
    case 'SAML':
      return state.metadataSource === 'file'
        ? { MetadataFile: trimmed(state.metadataFile) }
        : { MetadataURL: trimmed(state.metadataUrl) };
  }
}

export function toProviderInput(state: ProviderFormState): IdentityProviderInput {
  return {
    providerType: state.providerType,
    providerName: isNamedProviderType(state.providerType)
      ? state.providerName.trim()
      : state.providerType,
    providerDetails: toProviderDetails(state),
    attributeMapping: Object.fromEntries(
      state.mappings.map((row) => [row.userPoolAttribute, row.providerAttribute.trim()]),
    ),
    idpIdentifiers: state.identifiers.map((identifier) => identifier.trim()),
  };
}

/** The changed details. A SAML provider has one metadata source, so a new one is enough. */
function toChangedDetails(
  opened: ProviderFormState,
  edited: ProviderFormState,
): Record<string, string | null> | undefined {
  const openedDetails = toProviderDetails(opened);
  const editedDetails = toProviderDetails(edited);
  const changedEntries = Object.entries(editedDetails).filter(
    ([key, value]) => openedDetails[key] !== value,
  );
  const removedEntries =
    edited.providerType === 'SAML'
      ? []
      : Object.keys(openedDetails)
          .filter((key) => !Object.hasOwn(editedDetails, key))
          .map((key) => [key, null] as const);
  const changes = [...changedEntries, ...removedEntries];
  return changes.length === 0 ? undefined : Object.fromEntries(changes);
}

/** What the user changed since the form was opened, or undefined for no change. */
export function toProviderChanges(
  opened: ProviderFormState,
  edited: ProviderFormState,
): IdentityProviderChanges | undefined {
  const providerDetails = toChangedDetails(opened, edited);
  const { attributeMapping, idpIdentifiers } = toProviderInput(opened);
  const editedInput = toProviderInput(edited);
  const lists = changesSince(
    { attributeMapping, idpIdentifiers },
    {
      attributeMapping: editedInput.attributeMapping,
      idpIdentifiers: editedInput.idpIdentifiers,
    },
  );
  if (!providerDetails && !lists) return undefined;
  return {
    providerType: edited.providerType,
    ...(providerDetails ? { providerDetails } : {}),
    ...(lists
      ? {
          ...lists,
          loaded: {
            ...(lists.attributeMapping ? { attributeMapping } : {}),
            ...(lists.idpIdentifiers ? { idpIdentifiers } : {}),
          },
        }
      : {}),
  };
}
