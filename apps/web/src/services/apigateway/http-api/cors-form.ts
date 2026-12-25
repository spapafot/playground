import { changedFields } from '../../../utils/changed-fields';
import type { CorsChanges, CorsInput, HttpCors } from '../apigateway-types';

export const CORS_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', '*'];
const ANY_ORIGIN = '*';
const MAX_AGE_LIMIT_SECONDS = 86400;
/** scheme://host[:port], where the host may start with a "*." wildcard. */
const ORIGIN_PATTERN = /^[a-z][a-z0-9+.-]*:\/\/[^\s/]+$/i;

/** The form keeps lists as one value per line, which is how they are typed and pasted. */
export interface CorsFormValues {
  allowOrigins: string;
  allowHeaders: string;
  allowMethods: string[];
  exposeHeaders: string;
  maxAge: string;
  allowCredentials: boolean;
}

export interface CorsFormErrors {
  allowOrigins?: string;
  maxAge?: string;
  allowCredentials?: string;
}

function toLines(values: string[]): string {
  return values.join('\n');
}

export function splitLines(text: string): string[] {
  const values = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
  return [...new Set(values)];
}

export function toCorsFormValues(cors: HttpCors | null): CorsFormValues {
  return {
    allowOrigins: toLines(cors?.allowOrigins ?? []),
    allowHeaders: toLines(cors?.allowHeaders ?? []),
    allowMethods: cors?.allowMethods ?? [],
    exposeHeaders: toLines(cors?.exposeHeaders ?? []),
    maxAge: String(cors?.maxAge ?? 0),
    allowCredentials: cors?.allowCredentials ?? false,
  };
}

export function validateCorsForm(values: CorsFormValues): CorsFormErrors {
  const errors: CorsFormErrors = {};
  const origins = splitLines(values.allowOrigins);
  if (origins.some((origin) => origin !== ANY_ORIGIN && !ORIGIN_PATTERN.test(origin))) {
    errors.allowOrigins = 'Enter each origin as a URL such as https://example.com, or * for all.';
  }
  const maxAge = Number(values.maxAge);
  const isWholeNumber = values.maxAge.trim() !== '' && Number.isInteger(maxAge);
  if (!isWholeNumber || maxAge < 0 || maxAge > MAX_AGE_LIMIT_SECONDS) {
    errors.maxAge = `Enter a whole number of seconds from 0 to ${MAX_AGE_LIMIT_SECONDS}.`;
  }
  if (values.allowCredentials && origins.includes(ANY_ORIGIN)) {
    errors.allowCredentials =
      'Credentials cannot be allowed while every origin (*) is allowed. Name the origins instead.';
  }
  return errors;
}

export function toCorsInput(values: CorsFormValues): CorsInput {
  return {
    allowOrigins: splitLines(values.allowOrigins),
    allowHeaders: splitLines(values.allowHeaders),
    allowMethods: values.allowMethods,
    exposeHeaders: splitLines(values.exposeHeaders),
    maxAge: Number(values.maxAge),
    allowCredentials: values.allowCredentials,
  };
}

/** What the user changed since the form was opened, or null for nothing. */
export function corsChanges(opened: HttpCors | null, values: CorsFormValues): CorsChanges | null {
  const loaded = toCorsInput(toCorsFormValues(opened));
  const changes = changedFields(loaded, toCorsInput(values));
  if (Object.keys(changes).length === 0) return null;
  const { allowOrigins, allowHeaders, allowMethods, exposeHeaders } = loaded;
  return { ...changes, loaded: { allowOrigins, allowHeaders, allowMethods, exposeHeaders } };
}
