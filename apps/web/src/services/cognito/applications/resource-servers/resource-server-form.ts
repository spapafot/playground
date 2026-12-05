import type { ResourceServer, ResourceServerScope } from '../applications-types';

export interface ResourceServerFormState {
  name: string;
  identifier: string;
  scopes: ResourceServerScope[];
}

export interface ScopeErrors {
  scopeName?: string;
  scopeDescription?: string;
}

export interface ResourceServerErrors {
  name?: string;
  identifier?: string;
  scopes: ScopeErrors[];
}

const MAX_LENGTH = 256;
export const MAX_SCOPES = 100;
// Cognito's patterns: printable ASCII without '"' and '\'; scope names also without '/'
const IDENTIFIER_PATTERN = /^[\x21\x23-\x5B\x5D-\x7E]+$/;
const SCOPE_NAME_PATTERN = /^[\x21\x23-\x2E\x30-\x5B\x5D-\x7E]+$/;
const NAME_PATTERN = /^[\w\s+=,.@-]+$/;

export const NAME_CONSTRAINT =
  'Up to 256 characters. Use letters, numbers, spaces and the following special characters: + = , . @ -';
export const IDENTIFIER_CONSTRAINT =
  'Up to 256 characters, without spaces, quotation marks or backslashes. You can use a URL, ' +
  'for example https://api.example.com.';

function validateName(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a resource server name.';
  if (trimmed.length > MAX_LENGTH) return `Names can have up to ${MAX_LENGTH} characters.`;
  if (!NAME_PATTERN.test(trimmed)) return 'Use letters, numbers, spaces and + = , . @ -';
  return undefined;
}

function validateIdentifier(identifier: string): string | undefined {
  const trimmed = identifier.trim();
  if (!trimmed) return 'Enter a resource server identifier.';
  if (trimmed.length > MAX_LENGTH) return `Identifiers can have up to ${MAX_LENGTH} characters.`;
  if (!IDENTIFIER_PATTERN.test(trimmed)) {
    return 'Use printable characters without spaces, quotation marks or backslashes.';
  }
  return undefined;
}

function validateScope(scope: ResourceServerScope, isDuplicate: boolean): ScopeErrors {
  const scopeName = scope.scopeName.trim();
  const scopeDescription = scope.scopeDescription.trim();
  let scopeNameError: string | undefined;
  if (!scopeName) scopeNameError = 'Enter a scope name.';
  else if (scopeName.length > MAX_LENGTH) scopeNameError = 'Up to 256 characters.';
  else if (!SCOPE_NAME_PATTERN.test(scopeName)) {
    scopeNameError = 'Use printable characters without spaces, quotation marks or slashes.';
  } else if (isDuplicate) scopeNameError = 'Each scope name can appear only once.';
  return {
    scopeName: scopeNameError,
    scopeDescription: !scopeDescription
      ? 'Enter a description.'
      : scopeDescription.length > MAX_LENGTH
        ? 'Up to 256 characters.'
        : undefined,
  };
}

export function validateResourceServer(state: ResourceServerFormState): ResourceServerErrors {
  const names = state.scopes.map((scope) => scope.scopeName.trim());
  return {
    name: validateName(state.name),
    identifier: validateIdentifier(state.identifier),
    scopes: state.scopes.map((scope, index) =>
      validateScope(scope, names.indexOf(names[index] ?? '') !== index),
    ),
  };
}

export function hasResourceServerErrors(errors: ResourceServerErrors): boolean {
  return (
    errors.name !== undefined ||
    errors.identifier !== undefined ||
    errors.scopes.some(
      (scope) => scope.scopeName !== undefined || scope.scopeDescription !== undefined,
    )
  );
}

export function toResourceServer(state: ResourceServerFormState): ResourceServer {
  return {
    identifier: state.identifier.trim(),
    name: state.name.trim(),
    scopes: state.scopes.map((scope) => ({
      scopeName: scope.scopeName.trim(),
      scopeDescription: scope.scopeDescription.trim(),
    })),
  };
}
