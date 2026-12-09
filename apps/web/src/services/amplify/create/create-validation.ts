/** Field checks of the Create app forms, matching the API's schemas. */
const MAX_NAME_LENGTH = 255;
const WHITESPACE = /\s/;
const VARIABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
export const REQUIRED = 'Required';

export function appNameProblem(appName: string): string | null {
  const name = appName.trim();
  if (!name) {
    return REQUIRED;
  }
  return name.length > MAX_NAME_LENGTH ? 'Use 255 characters or fewer.' : null;
}

export function branchNameProblem(branchName: string): string | null {
  const name = branchName.trim();
  if (!name) {
    return REQUIRED;
  }
  if (WHITESPACE.test(name)) {
    return 'A branch name cannot contain spaces.';
  }
  return name.length > MAX_NAME_LENGTH ? 'Use 255 characters or fewer.' : null;
}

export function repositoryProblem(repository: string): string | null {
  const value = repository.trim();
  if (!value) {
    return REQUIRED;
  }
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname ? null : 'Enter an https:// URL.';
  } catch {
    return 'Enter an https:// URL.';
  }
}

export function variableNameProblem(name: string, otherNames: readonly string[]): string | null {
  if (!name) {
    return REQUIRED;
  }
  if (!VARIABLE_NAME.test(name)) {
    return 'Use letters, digits and underscores, not starting with a digit.';
  }
  return otherNames.includes(name) ? 'This key is already used.' : null;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return typeof error === 'string' ? error : 'Something went wrong.';
}
