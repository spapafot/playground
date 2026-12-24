import { changedFields } from '../../../utils/changed-fields';
import { functionNameFromArn, toFunctionArn, validateFunction } from '../apigateway-format';
import { definedChanges } from '../map-changes';
import type {
  AuthorizerChanges,
  AuthorizerInput,
  RestAuthorizer,
  RestAuthorizerType,
} from './rest-authorizers-types';

const MAX_NAME_LENGTH = 128;
const MAX_TTL_SECONDS = 3600;
/** The console's default authorization cache time. */
export const DEFAULT_TTL_SECONDS = 300;
const INTEGER_PATTERN = /^\d+$/;
const HEADER_NAME_PATTERN = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;
const SOURCE_KEY_PATTERN = /^[^\s,]+$/;
const ROLE_ARN_PATTERN = /^arn:aws[a-z-]*:iam::\d{12}:role\/[\w+=,.@/-]+$/;
const HEADER_SOURCE_PREFIX = 'method.request.header.';

export type AuthorizerKind = 'lambda' | 'cognito';
export type LambdaPayload = 'TOKEN' | 'REQUEST';
export type IdentitySourceType = 'header' | 'querystring' | 'context' | 'stageVariables';

export interface IdentitySourceRow {
  type: IdentitySourceType;
  key: string;
}

export interface AuthorizerFormValues {
  name: string;
  kind: AuthorizerKind;
  functionValue: string;
  invokeRole: string;
  payload: LambdaPayload;
  /** The header that carries the token, for token and Cognito authorizers. */
  tokenSource: string;
  tokenValidation: string;
  identitySources: IdentitySourceRow[];
  cachingEnabled: boolean;
  ttl: string;
  userPoolArns: string[];
}

export interface AuthorizerFormErrors {
  name?: string;
  functionValue?: string;
  invokeRole?: string;
  tokenSource?: string;
  tokenValidation?: string;
  identitySources?: string;
  identitySourceRows: (string | undefined)[];
  ttl?: string;
  userPoolArns?: string;
}

export const IDENTITY_SOURCE_TYPES: { value: IdentitySourceType; label: string }[] = [
  { value: 'header', label: 'Header' },
  { value: 'querystring', label: 'Query string' },
  { value: 'context', label: 'Context' },
  { value: 'stageVariables', label: 'Stage variable' },
];

const SOURCE_PREFIXES: Record<IdentitySourceType, string> = {
  header: 'method.request.header.',
  querystring: 'method.request.querystring.',
  context: 'context.',
  stageVariables: 'stageVariables.',
};

export function createDefaultAuthorizerValues(): AuthorizerFormValues {
  return {
    name: '',
    kind: 'lambda',
    functionValue: '',
    invokeRole: '',
    payload: 'TOKEN',
    tokenSource: '',
    tokenValidation: '',
    identitySources: [{ type: 'header', key: '' }],
    cachingEnabled: true,
    ttl: String(DEFAULT_TTL_SECONDS),
    userPoolArns: [],
  };
}

function parseIdentitySources(identitySource: string | null): IdentitySourceRow[] {
  return (identitySource ?? '')
    .split(',')
    .map((source) => source.trim())
    .filter(Boolean)
    .map((source) => {
      const type = (Object.keys(SOURCE_PREFIXES) as IdentitySourceType[]).find((candidate) =>
        source.startsWith(SOURCE_PREFIXES[candidate]),
      );
      return type
        ? { type, key: source.slice(SOURCE_PREFIXES[type].length) }
        : { type: 'header' as const, key: source };
    });
}

export function authorizerValuesFrom(authorizer: RestAuthorizer): AuthorizerFormValues {
  const ttl = authorizer.resultTtlInSeconds ?? DEFAULT_TTL_SECONDS;
  const headerSource = (authorizer.identitySource ?? '').startsWith(HEADER_SOURCE_PREFIX)
    ? (authorizer.identitySource ?? '').slice(HEADER_SOURCE_PREFIX.length)
    : '';
  return {
    name: authorizer.name,
    kind: authorizer.type === 'COGNITO_USER_POOLS' ? 'cognito' : 'lambda',
    functionValue: authorizer.functionArn ?? '',
    invokeRole: authorizer.credentials ?? '',
    payload: authorizer.type === 'REQUEST' ? 'REQUEST' : 'TOKEN',
    tokenSource: authorizer.type === 'REQUEST' ? '' : headerSource,
    tokenValidation: authorizer.identityValidationExpression ?? '',
    identitySources:
      authorizer.type === 'REQUEST' ? parseIdentitySources(authorizer.identitySource) : [],
    cachingEnabled: ttl > 0,
    ttl: String(ttl > 0 ? ttl : DEFAULT_TTL_SECONDS),
    userPoolArns: authorizer.providerArns,
  };
}

function isRegularExpression(value: string): boolean {
  try {
    new RegExp(value);
    return true;
  } catch {
    return false;
  }
}

function usesTokenSource(values: AuthorizerFormValues): boolean {
  return values.kind === 'cognito' || values.payload === 'TOKEN';
}

export function validateAuthorizer(
  values: AuthorizerFormValues,
  takenNames: string[],
): AuthorizerFormErrors {
  const errors: AuthorizerFormErrors = { identitySourceRows: [] };
  const name = values.name.trim();
  if (!name) errors.name = 'Enter an authorizer name.';
  else if (name.length > MAX_NAME_LENGTH) {
    errors.name = `The name can have up to ${MAX_NAME_LENGTH} characters.`;
  } else if (takenNames.includes(name)) {
    errors.name = `An authorizer named ${name} already exists in this API.`;
  }
  if (values.kind === 'cognito') {
    if (values.userPoolArns.length === 0) {
      errors.userPoolArns = 'Choose at least one Cognito user pool.';
    }
  } else {
    errors.functionValue = validateFunction(values.functionValue);
    if (values.invokeRole.trim() && !ROLE_ARN_PATTERN.test(values.invokeRole.trim())) {
      errors.invokeRole =
        'Enter the ARN of an IAM role, for example arn:aws:iam::000000000000:role/authorizer-invoke.';
    }
  }
  if (usesTokenSource(values)) {
    if (!HEADER_NAME_PATTERN.test(values.tokenSource.trim())) {
      errors.tokenSource =
        'Enter the name of the header that carries the token, such as Authorization.';
    }
    if (!isRegularExpression(values.tokenValidation)) {
      errors.tokenValidation = 'Enter a valid regular expression.';
    }
  } else {
    errors.identitySourceRows = values.identitySources.map((row) =>
      SOURCE_KEY_PATTERN.test(row.key.trim()) ? undefined : 'Enter a key without spaces or commas.',
    );
    if (values.identitySources.length === 0 && values.cachingEnabled) {
      errors.identitySources = 'Add an identity source, or turn authorization caching off.';
    }
  }
  if (values.kind === 'lambda' && values.cachingEnabled) {
    const ttl = Number(values.ttl);
    if (!INTEGER_PATTERN.test(values.ttl.trim()) || ttl < 1 || ttl > MAX_TTL_SECONDS) {
      errors.ttl = `Enter a TTL from 1 to ${MAX_TTL_SECONDS} seconds.`;
    }
  }
  return errors;
}

export function hasAuthorizerErrors(errors: AuthorizerFormErrors): boolean {
  const { identitySourceRows, ...fields } = errors;
  return Object.values(fields).some(Boolean) || identitySourceRows.some(Boolean);
}

function authorizerType(values: AuthorizerFormValues): RestAuthorizerType {
  return values.kind === 'cognito' ? 'COGNITO_USER_POOLS' : values.payload;
}

/**
 * Cognito authorizers have no caching setting on the form; they keep the TTL they have, and a
 * new one gets the console's default.
 */
export function buildAuthorizerInput(
  values: AuthorizerFormValues,
  existing: RestAuthorizer | null,
): AuthorizerInput {
  const lambda = values.kind === 'lambda';
  const invokeRole = values.invokeRole.trim();
  const tokenSource = usesTokenSource(values);
  return {
    name: values.name.trim(),
    type: authorizerType(values),
    functionArn: lambda ? toFunctionArn(values.functionValue) : null,
    // A role the authorizer assumes replaces the resource-based permission
    grantPermission: lambda && !invokeRole,
    credentials: lambda && invokeRole ? invokeRole : null,
    identitySource: tokenSource
      ? `${HEADER_SOURCE_PREFIX}${values.tokenSource.trim()}`
      : values.identitySources
          .map((row) => `${SOURCE_PREFIXES[row.type]}${row.key.trim()}`)
          .join(', '),
    identityValidationExpression: tokenSource ? values.tokenValidation : '',
    resultTtlInSeconds: lambda
      ? values.cachingEnabled
        ? Number(values.ttl)
        : 0
      : (existing?.resultTtlInSeconds ?? DEFAULT_TTL_SECONDS),
    providerArns: lambda ? [] : values.userPoolArns,
  };
}

/**
 * What the user changed since the form was opened, or null for nothing. API Gateway gets the
 * permission again only for another function, or when the role that replaced it goes. Caching and
 * its identity sources go together when the `stored` authorizer lacks what the other one needs.
 */
export function authorizerChanges(
  opened: RestAuthorizer,
  values: AuthorizerFormValues,
  stored: RestAuthorizer,
): AuthorizerChanges | null {
  const edited = buildAuthorizerInput(values, opened);
  const changes: AuthorizerChanges = changedFields(
    buildAuthorizerInput(authorizerValuesFrom(opened), opened),
    edited,
  );
  if (Object.keys(changes).length === 0) return null;
  if (changes.resultTtlInSeconds && !stored.identitySource) {
    changes.identitySource = edited.identitySource;
  }
  if (changes.identitySource === '' && stored.resultTtlInSeconds) {
    changes.resultTtlInSeconds = edited.resultTtlInSeconds;
  }
  const loaded = definedChanges({
    providerArns: changes.providerArns && opened.providerArns,
    identitySource: changes.identitySource === undefined ? undefined : stored.identitySource,
  });
  return {
    ...changes,
    ...(changes.functionArn && edited.grantPermission && { grantPermission: true }),
    ...(loaded && { loaded }),
  };
}

/** For a save that was refused: the identity sources and the caching that are stored now. */
export function describeIdentity(stored: RestAuthorizer): string {
  const identity = stored.identitySource
    ? `The identity sources are ${stored.identitySource} now`
    : 'It has no identity sources now';
  return stored.resultTtlInSeconds
    ? `${identity}, with a TTL of ${stored.resultTtlInSeconds} seconds.`
    : `${identity}, without caching.`;
}

export function formatAuthorizerTarget(authorizer: RestAuthorizer): string {
  if (authorizer.type === 'COGNITO_USER_POOLS') {
    return authorizer.providerArns.map((arn) => arn.split('/').pop() ?? arn).join(', ');
  }
  return authorizer.functionArn ? functionNameFromArn(authorizer.functionArn) : '-';
}

/** Header names and query strings a test call can fill in, from the identity sources. */
export function testableSources(authorizer: RestAuthorizer): IdentitySourceRow[] {
  if (authorizer.type !== 'REQUEST') {
    const header = (authorizer.identitySource ?? '').slice(HEADER_SOURCE_PREFIX.length);
    return header ? [{ type: 'header', key: header }] : [];
  }
  return parseIdentitySources(authorizer.identitySource).filter((row) => row.type !== 'context');
}
