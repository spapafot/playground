import { changedFields } from '../../../utils/changed-fields';
import { REST_METHODS } from '../apigateway-format';
import type { CorsGatewayResponse, CorsSettings, EnableCorsInput } from './rest-cors-api';

const MAX_AGE_LIMIT_SECONDS = 86400;
const INTEGER_PATTERN = /^\d+$/;
const OPTIONS_METHOD = 'OPTIONS';
export const ANY_METHOD = 'ANY';
/** A stored `*` allows every method. */
const ALL_METHODS = '*';
/** The console's default Access-Control-Allow-Headers. */
export const DEFAULT_ALLOW_HEADERS =
  'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token';
const QUOTE_MESSAGE = 'Values cannot contain single quotes.';

export interface CorsFormValues {
  gatewayResponses: CorsGatewayResponse[];
  methods: string[];
  allowHeaders: string;
  allowOrigin: string;
  exposeHeaders: string;
  maxAge: string;
  allowCredentials: boolean;
}

export interface CorsFormErrors {
  allowHeaders?: string;
  allowOrigin?: string;
  exposeHeaders?: string;
  maxAge?: string;
  allowCredentials?: string;
}

/**
 * The methods to choose from, besides OPTIONS. An ANY method answers every method, and a browser
 * understands only their names, so they are listed instead of ANY.
 */
export function listedMethods(resourceMethods: string[]): string[] {
  const methods = resourceMethods.includes(ANY_METHOD) ? REST_METHODS : resourceMethods;
  return methods.filter((method) => method !== OPTIONS_METHOD && method !== ANY_METHOD);
}

/**
 * A resource with CORS starts from its stored settings. For one without, every method but OPTIONS
 * starts selected, as in the console.
 */
export function createCorsValues(
  resourceMethods: string[],
  stored: CorsSettings | null,
): CorsFormValues {
  const methods = listedMethods(resourceMethods);
  if (stored) {
    return {
      // The gateway responses belong to the whole API, so only the user adds headers to them
      gatewayResponses: [],
      methods: stored.methods.includes(ALL_METHODS)
        ? methods
        : methods.filter((method) => stored.methods.includes(method)),
      allowHeaders: stored.allowHeaders,
      allowOrigin: stored.allowOrigin,
      exposeHeaders: stored.exposeHeaders,
      maxAge: stored.maxAge === null ? '' : String(stored.maxAge),
      allowCredentials: stored.allowCredentials,
    };
  }
  return {
    gatewayResponses: [],
    methods,
    allowHeaders: DEFAULT_ALLOW_HEADERS,
    allowOrigin: '*',
    exposeHeaders: '',
    maxAge: '',
    allowCredentials: false,
  };
}

function literalError(value: string, emptyMessage?: string): string | undefined {
  if (emptyMessage && !value.trim()) return emptyMessage;
  return value.includes("'") ? QUOTE_MESSAGE : undefined;
}

export function validateCors(values: CorsFormValues): CorsFormErrors {
  const errors: CorsFormErrors = {
    allowHeaders: literalError(values.allowHeaders, 'Enter the headers the browser may send.'),
    allowOrigin: literalError(
      values.allowOrigin,
      'Enter an origin such as * or https://example.com.',
    ),
    exposeHeaders: literalError(values.exposeHeaders),
  };
  const maxAge = values.maxAge.trim();
  if (maxAge && (!INTEGER_PATTERN.test(maxAge) || Number(maxAge) > MAX_AGE_LIMIT_SECONDS)) {
    errors.maxAge = `Enter a number of seconds from 0 to ${MAX_AGE_LIMIT_SECONDS}.`;
  }
  if (values.allowCredentials && values.allowOrigin.trim() === '*') {
    errors.allowCredentials = 'Browsers refuse credentials when the origin is *. Enter an origin.';
  }
  return errors;
}

const NO_CORS: CorsSettings = {
  methods: [],
  allowHeaders: '',
  allowOrigin: '',
  exposeHeaders: '',
  maxAge: null,
  allowCredentials: false,
};

/** For a save that was refused: the headers that are stored now, unlike when the form opened. */
export function describeCorsChanges(
  opened: CorsSettings | null,
  stored: CorsSettings | null,
): string {
  if (!stored) return opened ? 'The resource has no CORS settings now.' : '';
  const changes = changedFields(opened ?? NO_CORS, stored);
  const headers: [keyof CorsSettings, string, string][] = [
    ['allowOrigin', 'Access-Control-Allow-Origin', stored.allowOrigin],
    ['methods', 'Access-Control-Allow-Methods', stored.methods.join(', ')],
    ['allowHeaders', 'Access-Control-Allow-Headers', stored.allowHeaders],
    ['exposeHeaders', 'Access-Control-Expose-Headers', stored.exposeHeaders],
    ['maxAge', 'Access-Control-Max-Age', String(stored.maxAge ?? '')],
    ['allowCredentials', 'Access-Control-Allow-Credentials', stored.allowCredentials ? 'true' : ''],
  ];
  const texts = headers
    .filter(([field]) => field in changes)
    .map(([, header, value]) => (value ? `${header} ${value}` : `no ${header}`));
  return texts.length > 0 ? `It now has ${texts.join('; ')}.` : '';
}

export function hasCorsErrors(errors: CorsFormErrors): boolean {
  return Object.values(errors).some(Boolean);
}

/** `listed` are the methods that the form shows: a ticked one can be deleted elsewhere. */
export function buildCorsInput(
  values: CorsFormValues,
  listed: string[],
  loaded: CorsSettings | null,
): EnableCorsInput {
  const maxAge = values.maxAge.trim();
  return {
    gatewayResponses: values.gatewayResponses,
    methods: values.methods.filter((method) => listed.includes(method)),
    allowHeaders: values.allowHeaders.trim(),
    allowOrigin: values.allowOrigin.trim(),
    exposeHeaders: values.exposeHeaders.trim(),
    maxAge: maxAge ? Number(maxAge) : null,
    allowCredentials: values.allowCredentials,
    loaded,
  };
}
