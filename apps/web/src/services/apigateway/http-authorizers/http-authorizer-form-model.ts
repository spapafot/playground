import { changedFields } from '../../../utils/changed-fields';
import { functionNameFromArn, toFunctionArn, validateFunction } from '../apigateway-format';
import type { HttpRoute } from '../apigateway-types';
import { definedChanges } from '../map-changes';
import type {
  HttpAuthorizer,
  HttpAuthorizerChanges,
  HttpAuthorizerInput,
  RouteAuthorizationInput,
} from './http-authorizers-types';

export type HttpAuthorizerKind = 'jwt' | 'lambda';
export type PayloadFormatVersion = '1.0' | '2.0';

export interface HttpAuthorizerFormValues {
  kind: HttpAuthorizerKind;
  name: string;
  /** JWT: where the token comes from. */
  identitySource: string;
  issuer: string;
  /** JWT: one audience (app client ID) per line. */
  audiences: string;
  functionValue: string;
  grantPermission: boolean;
  payloadFormatVersion: PayloadFormatVersion;
  simpleResponses: boolean;
  /** Lambda: one identity source per line. */
  identitySources: string;
  cachingEnabled: boolean;
  ttl: string;
}

export type HttpAuthorizerFormErrors = Partial<Record<keyof HttpAuthorizerFormValues, string>>;

export const DEFAULT_IDENTITY_SOURCE = '$request.header.Authorization';
const DEFAULT_TTL_SECONDS = 300;
const MAX_TTL_SECONDS = 3600;
const MAX_NAME_LENGTH = 128;
const NAME_PATTERN = /^[\w-]+$/;
const JWT_IDENTITY_PATTERN = /^\$request\.(header|querystring)\.[\w-]+$/;
const LAMBDA_IDENTITY_PATTERN =
  /^\$(request\.(header|querystring)\.[\w-]+|context\.[\w.]+|stageVariables\.\w+)$/;
const HTTPS_URL_PATTERN = /^https:\/\/\S+$/;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

export function splitLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** Scopes are separated by spaces or new lines, as OAuth writes them. */
export function splitScopes(text: string): string[] {
  return text.split(/\s+/).filter((scope) => scope.length > 0);
}

export function createDefaultHttpAuthorizerValues(): HttpAuthorizerFormValues {
  return {
    kind: 'jwt',
    name: '',
    identitySource: DEFAULT_IDENTITY_SOURCE,
    issuer: '',
    audiences: '',
    functionValue: '',
    grantPermission: true,
    payloadFormatVersion: '2.0',
    simpleResponses: true,
    identitySources: DEFAULT_IDENTITY_SOURCE,
    cachingEnabled: false,
    ttl: String(DEFAULT_TTL_SECONDS),
  };
}

export function httpAuthorizerValuesFrom(authorizer: HttpAuthorizer): HttpAuthorizerFormValues {
  const defaults = createDefaultHttpAuthorizerValues();
  if (authorizer.type === 'JWT') {
    return {
      ...defaults,
      kind: 'jwt',
      name: authorizer.name,
      identitySource: authorizer.identitySources[0] ?? DEFAULT_IDENTITY_SOURCE,
      issuer: authorizer.issuer ?? '',
      audiences: authorizer.audiences.join('\n'),
    };
  }
  return {
    ...defaults,
    kind: 'lambda',
    name: authorizer.name,
    functionValue: authorizer.functionArn ?? '',
    // The permission was granted when the authorizer was made
    grantPermission: false,
    payloadFormatVersion: authorizer.payloadFormatVersion === '1.0' ? '1.0' : '2.0',
    simpleResponses: authorizer.simpleResponses,
    identitySources: authorizer.identitySources.join('\n'),
    cachingEnabled: authorizer.resultTtlInSeconds > 0,
    ttl: String(authorizer.resultTtlInSeconds || DEFAULT_TTL_SECONDS),
  };
}

function validateName(name: string, takenNames: readonly string[]): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a name.';
  if (trimmed.length > MAX_NAME_LENGTH) return `Use at most ${MAX_NAME_LENGTH} characters.`;
  if (!NAME_PATTERN.test(trimmed)) return 'Use letters, numbers, hyphens and underscores.';
  if (takenNames.includes(trimmed))
    return `An authorizer named ${trimmed} already exists in this API.`;
  return undefined;
}

function validateJwt(values: HttpAuthorizerFormValues, errors: HttpAuthorizerFormErrors): void {
  if (!JWT_IDENTITY_PATTERN.test(values.identitySource.trim())) {
    errors.identitySource =
      'Enter $request.header.<name> or $request.querystring.<name>, for example $request.header.Authorization.';
  }
  if (!HTTPS_URL_PATTERN.test(values.issuer.trim())) {
    errors.issuer = 'Enter the issuer as an https:// URL.';
  }
  if (splitLines(values.audiences).length === 0) {
    errors.audiences = 'Enter at least one audience, such as an app client ID.';
  }
}

function validateLambda(values: HttpAuthorizerFormValues, errors: HttpAuthorizerFormErrors): void {
  errors.functionValue = validateFunction(values.functionValue);
  const sources = splitLines(values.identitySources);
  const invalidSource = sources.find((source) => !LAMBDA_IDENTITY_PATTERN.test(source));
  if (invalidSource !== undefined) {
    errors.identitySources = `${invalidSource} is not an identity source. Use $request.header.<name>, $request.querystring.<name>, $context.<name> or $stageVariables.<name>.`;
  } else if (values.cachingEnabled && sources.length === 0) {
    errors.identitySources = 'Caching needs at least one identity source.';
  }
  if (values.cachingEnabled) {
    const ttl = values.ttl.trim();
    const seconds = Number(ttl);
    if (!WHOLE_NUMBER_PATTERN.test(ttl) || seconds < 1 || seconds > MAX_TTL_SECONDS) {
      errors.ttl = `Enter a TTL from 1 to ${MAX_TTL_SECONDS} seconds.`;
    }
  }
}

export function validateHttpAuthorizer(
  values: HttpAuthorizerFormValues,
  takenNames: readonly string[],
): HttpAuthorizerFormErrors {
  const errors: HttpAuthorizerFormErrors = { name: validateName(values.name, takenNames) };
  if (values.kind === 'jwt') validateJwt(values, errors);
  else validateLambda(values, errors);
  return errors;
}

export function hasHttpAuthorizerErrors(errors: HttpAuthorizerFormErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

export function buildHttpAuthorizerInput(values: HttpAuthorizerFormValues): HttpAuthorizerInput {
  const name = values.name.trim();
  if (values.kind === 'jwt') {
    return {
      type: 'JWT',
      name,
      identitySource: values.identitySource.trim(),
      issuer: values.issuer.trim(),
      audiences: splitLines(values.audiences),
    };
  }
  return {
    type: 'REQUEST',
    name,
    functionArn: toFunctionArn(values.functionValue),
    grantPermission: values.grantPermission,
    payloadFormatVersion: values.payloadFormatVersion,
    simpleResponses: values.payloadFormatVersion === '2.0' && values.simpleResponses,
    identitySources: splitLines(values.identitySources),
    resultTtlInSeconds: values.cachingEnabled ? Number(values.ttl.trim()) : 0,
  };
}

/**
 * What the user changed since the form was opened, or null for nothing. Caching and its identity
 * sources go together when the `stored` authorizer lacks what the other one needs.
 */
export function httpAuthorizerChanges(
  opened: HttpAuthorizer,
  values: HttpAuthorizerFormValues,
  stored: HttpAuthorizer,
): HttpAuthorizerChanges | null {
  const input: HttpAuthorizerChanges = buildHttpAuthorizerInput(values);
  const changes = changedFields<HttpAuthorizerChanges>(
    buildHttpAuthorizerInput(httpAuthorizerValuesFrom(opened)),
    input,
  );
  if (Object.keys(changes).length === 0) return null;
  if (changes.resultTtlInSeconds && stored.identitySources.length === 0) {
    changes.identitySources = input.identitySources;
  }
  if (changes.identitySources?.length === 0 && stored.resultTtlInSeconds > 0) {
    changes.resultTtlInSeconds = input.resultTtlInSeconds;
  }
  const loaded = definedChanges({
    audiences: changes.audiences && opened.audiences,
    identitySources:
      changes.identitySource || changes.identitySources ? stored.identitySources : undefined,
  });
  return loaded ? { ...changes, loaded } : changes;
}

/** For a save that was refused: the identity sources and the caching that are stored now. */
export function describeIdentity(stored: HttpAuthorizer): string {
  const sources = stored.identitySources.join(', ');
  const identity = sources
    ? `The identity sources are ${sources} now`
    : 'It has no identity sources now';
  if (stored.type === 'JWT') return `${identity}.`;
  return stored.resultTtlInSeconds > 0
    ? `${identity}, with a TTL of ${stored.resultTtlInSeconds} seconds.`
    : `${identity}, without caching.`;
}

export function formatAuthorizerKind(authorizer: HttpAuthorizer): string {
  return authorizer.type === 'JWT' ? 'JWT' : 'Lambda';
}

/** The issuer of a JWT authorizer, or the function name of a Lambda one. */
export function formatAuthorizerTarget(authorizer: HttpAuthorizer): string {
  if (authorizer.type === 'JWT') return authorizer.issuer ?? '';
  return authorizer.functionArn ? functionNameFromArn(authorizer.functionArn) : '';
}

const AUTHORIZATION_LABELS: Record<string, string> = {
  NONE: 'None',
  AWS_IAM: 'IAM',
  JWT: 'JWT',
  CUSTOM: 'Lambda',
};

/** "None", "IAM", or the authorizer type with its name, such as "JWT (cognito)". */
export function formatRouteAuthorization(
  route: HttpRoute,
  authorizers: readonly HttpAuthorizer[],
): string {
  const label = AUTHORIZATION_LABELS[route.authorizationType] ?? route.authorizationType;
  if (route.authorizationType !== 'JWT' && route.authorizationType !== 'CUSTOM') return label;
  const authorizer = authorizers.find((candidate) => candidate.id === route.authorizerId);
  return `${label} (${authorizer?.name ?? route.authorizerId ?? ''})`;
}

/** "NONE", "AWS_IAM", or the ID of the chosen authorizer. */
export type RouteAuthorizationChoice = string;
export const NO_AUTHORIZATION = 'NONE';
export const IAM_AUTHORIZATION = 'AWS_IAM';

export function routeAuthorizationChoice(route: HttpRoute): RouteAuthorizationChoice {
  if (route.authorizationType === 'JWT' || route.authorizationType === 'CUSTOM') {
    return route.authorizerId ?? NO_AUTHORIZATION;
  }
  return route.authorizationType === IAM_AUTHORIZATION ? IAM_AUTHORIZATION : NO_AUTHORIZATION;
}

export function buildRouteAuthorization(
  choice: RouteAuthorizationChoice,
  scopesText: string,
  authorizers: readonly HttpAuthorizer[],
): RouteAuthorizationInput {
  if (choice === NO_AUTHORIZATION || choice === IAM_AUTHORIZATION) {
    return { authorizationType: choice, authorizerId: null, scopes: [] };
  }
  const authorizer = authorizers.find((candidate) => candidate.id === choice);
  const isJwt = authorizer?.type === 'JWT';
  return {
    authorizationType: isJwt ? 'JWT' : 'CUSTOM',
    authorizerId: choice,
    scopes: isJwt ? splitScopes(scopesText) : [],
  };
}
