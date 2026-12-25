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

/** The lists in which * covers every entry. In the header lists it does not cover Authorization. */
const WILDCARD_LISTS = [
  ['allowOrigins', 'Allow origin'],
  ['allowMethods', 'Allow methods'],
] as const;
const WILDCARD = '*';

/**
 * The lists that a save is compared with. A chosen * replaces a whole list, so that list goes with
 * the entries that are `stored` now; the others go with the ones that the form was opened with.
 */
export function loadedCorsFor(
  edited: Partial<FunctionUrlCors>,
  opened: FunctionUrlCors,
  stored: FunctionUrlCors,
): FunctionUrlCors {
  const replaced = WILDCARD_LISTS.filter(([field]) => edited[field]?.includes(WILDCARD));
  return {
    ...opened,
    ...Object.fromEntries(replaced.map(([field]) => [field, stored[field]])),
  };
}

function describeCors(cors: FunctionUrlCors): string {
  const values: [string, string][] = [
    ['Allow origin', joinValues(cors.allowOrigins)],
    ['Expose headers', joinValues(cors.exposeHeaders)],
    ['Allow headers', joinValues(cors.allowHeaders)],
    ['Allow methods', joinValues(cors.allowMethods)],
    ['Max age', cors.maxAge === null ? '' : `${cors.maxAge} seconds`],
    ['Allow credentials', cors.allowCredentials ? 'yes' : ''],
  ];
  return values
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`)
    .join('; ');
}

/** For a save that was refused: what is stored now, and what the next save does with it. */
export function describeCorsConflict(
  opened: FunctionUrlCors | null,
  stored: FunctionUrlCors | null,
  edited: FunctionUrlCors | null,
): string {
  if (!stored) return 'CORS is off now. Saving again uses the settings above.';
  if (!opened) {
    return `CORS is on now (${describeCors(stored)}). Saving again uses the settings above.`;
  }
  const replaced = WILDCARD_LISTS.flatMap(([field, label]) => {
    const added = stored[field].filter(
      (entry) => entry !== WILDCARD && !opened[field].includes(entry),
    );
    return edited?.[field].includes(WILDCARD) && added.length > 0
      ? [`${label} also has ${joinValues(added)} now.`]
      : [];
  });
  return replaced.length > 0
    ? `${replaced.join(' ')} Saving again stores * alone.`
    : 'Saving again keeps the entries that were added elsewhere.';
}

export function hasCorsErrors(errors: CorsErrors): boolean {
  return Object.values(errors).some(Boolean);
}
