import type { CorsGatewayResponse, EnableCorsInput } from './rest-cors-api';

const MAX_AGE_LIMIT_SECONDS = 86400;
const INTEGER_PATTERN = /^\d+$/;
const OPTIONS_METHOD = 'OPTIONS';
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

/** Every method of the resource but OPTIONS starts selected, as in the console. */
export function createCorsValues(resourceMethods: string[]): CorsFormValues {
  return {
    gatewayResponses: [],
    methods: resourceMethods.filter((method) => method !== OPTIONS_METHOD),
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

export function hasCorsErrors(errors: CorsFormErrors): boolean {
  return Object.values(errors).some(Boolean);
}

export function buildCorsInput(values: CorsFormValues): EnableCorsInput {
  const maxAge = values.maxAge.trim();
  return {
    gatewayResponses: values.gatewayResponses,
    methods: values.methods,
    allowHeaders: values.allowHeaders.trim(),
    allowOrigin: values.allowOrigin.trim(),
    exposeHeaders: values.exposeHeaders.trim(),
    maxAge: maxAge ? Number(maxAge) : null,
    allowCredentials: values.allowCredentials,
  };
}
