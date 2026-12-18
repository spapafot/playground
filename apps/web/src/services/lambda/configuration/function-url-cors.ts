import type { FunctionUrlCors } from '../lambda-types';

export const CORS_METHODS = ['*', 'GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'];
export const MAX_CORS_AGE_SECONDS = 86_400;

/** What ticking the CORS check box starts from: every origin and method. */
export const DEFAULT_CORS: FunctionUrlCors = {
  allowOrigins: ['*'],
  allowMethods: ['*'],
  allowHeaders: [],
  exposeHeaders: [],
  maxAge: null,
  allowCredentials: false,
};

export interface CorsErrors {
  allowOrigins?: string;
  maxAge?: string;
}

/** "a, b" to ["a", "b"]; the fields take values separated by commas. */
export function splitValues(text: string): string[] {
  return text
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

export function joinValues(values: string[]): string {
  return values.join(', ');
}

export function validateCors(cors: FunctionUrlCors | null): CorsErrors {
  if (!cors) return {};
  const errors: CorsErrors = {};
  if (cors.allowOrigins.length === 0) {
    errors.allowOrigins = 'Enter at least one origin, or * for any origin.';
  }
  if (cors.maxAge !== null && (cors.maxAge < 0 || cors.maxAge > MAX_CORS_AGE_SECONDS)) {
    errors.maxAge = `Enter a whole number of seconds from 0 to ${MAX_CORS_AGE_SECONDS}.`;
  }
  return errors;
}

export function hasCorsErrors(errors: CorsErrors): boolean {
  return Object.values(errors).some(Boolean);
}
