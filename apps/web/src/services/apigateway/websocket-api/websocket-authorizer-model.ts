import { toFunctionArn, validateFunction } from '../apigateway-format';
import type { WebSocketAuthorizer, WebSocketAuthorizerInput } from './websocket-types';

const MAX_NAME_LENGTH = 128;
const MAX_IDENTITY_SOURCES = 10;
const NAME_PATTERN = /^[\w-]+$/;
const IDENTITY_SOURCE_PATTERN = /^route\.request\.(header|querystring)\.([\w-]+)$/;

/** Where the connection request carries the value the authorizer reads. */
export type IdentitySourceLocation = 'header' | 'querystring';

export interface IdentitySourceDraft {
  location: IdentitySourceLocation;
  name: string;
}

export interface AuthorizerDraft {
  name: string;
  functionArn: string;
  grantPermission: boolean;
  identitySources: IdentitySourceDraft[];
}

export interface AuthorizerErrors {
  name?: string;
  function?: string;
  identitySources?: string;
  sourceNames: Array<string | undefined>;
}

export { MAX_IDENTITY_SOURCES };

function toSourceDraft(source: string): IdentitySourceDraft {
  const match = IDENTITY_SOURCE_PATTERN.exec(source);
  return match
    ? { location: match[1] as IdentitySourceLocation, name: match[2] ?? '' }
    : { location: 'header', name: source };
}

/** A new authorizer reads a token query string parameter; an existing one keeps its settings. */
export function createAuthorizerDraft(authorizer?: WebSocketAuthorizer): AuthorizerDraft {
  if (!authorizer) {
    return {
      name: '',
      functionArn: '',
      grantPermission: true,
      identitySources: [{ location: 'querystring', name: 'token' }],
    };
  }
  return {
    name: authorizer.name,
    functionArn: authorizer.functionArn ?? '',
    grantPermission: true,
    identitySources: authorizer.identitySources.map(toSourceDraft),
  };
}

function validateName(name: string, takenNames: readonly string[]): string | undefined {
  if (!name) return 'Enter an authorizer name.';
  if (name.length > MAX_NAME_LENGTH) {
    return `Authorizer names can have up to ${MAX_NAME_LENGTH} characters.`;
  }
  if (!NAME_PATTERN.test(name)) return 'Use letters, numbers, - and _.';
  if (takenNames.includes(name)) return `The API already has an authorizer ${name}.`;
  return undefined;
}

function validateSourceName(name: string): string | undefined {
  if (!name) return 'Enter a name.';
  if (!NAME_PATTERN.test(name)) return 'Use letters, numbers, - and _.';
  return undefined;
}

/** takenNames: the names of the API's other authorizers. */
export function validateAuthorizer(
  draft: AuthorizerDraft,
  takenNames: readonly string[],
): AuthorizerErrors {
  return {
    name: validateName(draft.name.trim(), takenNames),
    function: validateFunction(draft.functionArn),
    identitySources:
      draft.identitySources.length === 0 ? 'Add at least one identity source.' : undefined,
    sourceNames: draft.identitySources.map((source) => validateSourceName(source.name.trim())),
  };
}

export function hasAuthorizerErrors(errors: AuthorizerErrors): boolean {
  return (
    errors.name !== undefined ||
    errors.function !== undefined ||
    errors.identitySources !== undefined ||
    errors.sourceNames.some((message) => message !== undefined)
  );
}

export function toAuthorizerInput(draft: AuthorizerDraft): WebSocketAuthorizerInput {
  return {
    name: draft.name.trim(),
    functionArn: toFunctionArn(draft.functionArn),
    grantPermission: draft.grantPermission,
    identitySources: draft.identitySources.map(
      (source) => `route.request.${source.location}.${source.name.trim()}`,
    ),
  };
}

/** "Header Auth" or "Query string token", as the list shows identity sources. */
export function formatIdentitySource(source: string): string {
  const { location, name } = toSourceDraft(source);
  return `${location === 'header' ? 'Header' : 'Query string'} ${name}`;
}
