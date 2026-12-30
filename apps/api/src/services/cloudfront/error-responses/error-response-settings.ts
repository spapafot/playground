import type { CustomErrorResponse } from '@aws-sdk/client-cloudfront';

export interface ErrorResponseSettings {
  errorCode: number;
  /** In seconds. */
  minTtl: number;
  /** Null, like the response code, when the error of the origin goes to the viewer. */
  pagePath: string | null;
  responseCode: string | null;
}

const DEFAULT_ERROR_TTL = 10;

export function toErrorResponse(response: CustomErrorResponse): ErrorResponseSettings {
  return {
    errorCode: response.ErrorCode ?? 0,
    minTtl: response.ErrorCachingMinTTL ?? DEFAULT_ERROR_TTL,
    pagePath: response.ResponsePagePath || null,
    responseCode: response.ResponseCode || null,
  };
}

export function fromErrorResponse(settings: ErrorResponseSettings): CustomErrorResponse {
  return {
    ErrorCode: settings.errorCode,
    ErrorCachingMinTTL: settings.minTtl,
    ...(settings.pagePath && {
      ResponsePagePath: settings.pagePath,
      ResponseCode: settings.responseCode ?? undefined,
    }),
  };
}
