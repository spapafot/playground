import type { DistributionErrorResponse, SaveErrorResponseInput } from './networking-types';

/** The error codes of an origin that Lightsail lets a distribution answer in its own way. */
export const ERROR_CODES = [400, 403, 404, 405, 414, 416, 500, 501, 502, 503, 504] as const;
/** The codes that a viewer can get with a page. */
export const RESPONSE_CODES = ['200', ...ERROR_CODES.map(String)] as const;
export const MAX_ERROR_RESPONSES = 10;
const DEFAULT_TTL_SECONDS = 10;
const MAX_TTL_SECONDS = 31_536_000;
const DIGITS_PATTERN = /^\d+$/;
const PATH_PATTERN = /^\/[^\s#%^]*$/;

export type ErrorResponseType = 'default' | 'custom';

export const ERROR_RESPONSE_TYPE_LABELS: Record<ErrorResponseType, string> = {
  default: 'Default error response',
  custom: 'Custom error response',
};

export interface ErrorResponseDraft {
  type: ErrorResponseType;
  errorCode: number | null;
  minimumTtl: string;
  responsePagePath: string;
  responseCode: string | null;
}

export interface ErrorResponseErrors {
  errorCode?: string;
  minimumTtl?: string;
  responsePagePath?: string;
  responseCode?: string;
}

export function errorResponseType(response: DistributionErrorResponse): ErrorResponseType {
  return response.responsePagePath || response.responseCode ? 'custom' : 'default';
}

export function toErrorResponseDraft(
  response: DistributionErrorResponse | undefined,
): ErrorResponseDraft {
  return {
    type: response ? errorResponseType(response) : 'default',
    errorCode: response?.errorCode ?? null,
    minimumTtl: String(response?.minimumTtl ?? DEFAULT_TTL_SECONDS),
    responsePagePath: response?.responsePagePath ?? '',
    responseCode: response?.responseCode ?? null,
  };
}

export function errorResponseErrors(draft: ErrorResponseDraft): ErrorResponseErrors {
  const errors: ErrorResponseErrors = {};
  const minimumTtl = draft.minimumTtl.trim();
  if (draft.errorCode === null) errors.errorCode = 'Choose an HTTP error code.';
  if (!DIGITS_PATTERN.test(minimumTtl) || Number(minimumTtl) > MAX_TTL_SECONDS) {
    errors.minimumTtl = 'Enter whole seconds from 0 to 31,536,000.';
  }
  if (draft.type === 'default') return errors;
  if (!PATH_PATTERN.test(draft.responsePagePath.trim())) {
    errors.responsePagePath = 'Start the path with / and leave out spaces, #, % and ^.';
  }
  if (!draft.responseCode) errors.responseCode = 'Choose an HTTP response code.';
  return errors;
}

export function toErrorResponseInput(
  draft: ErrorResponseDraft,
): SaveErrorResponseInput['errorResponse'] {
  const isCustom = draft.type === 'custom';
  return {
    errorCode: draft.errorCode ?? 0,
    minimumTtl: Number(draft.minimumTtl.trim()),
    responsePagePath: isCustom ? draft.responsePagePath.trim() : undefined,
    responseCode: isCustom ? (draft.responseCode ?? undefined) : undefined,
  };
}

/** "the page /404.html with the code 404, minimum TTL 10 seconds". */
export function describeErrorResponse(response: DistributionErrorResponse): string {
  const answer =
    errorResponseType(response) === 'custom'
      ? `the page ${response.responsePagePath ?? '-'} with the code ${response.responseCode ?? '-'}`
      : 'the default error page';
  return `${answer}, minimum TTL ${response.minimumTtl.toLocaleString('en-US')} seconds`;
}
