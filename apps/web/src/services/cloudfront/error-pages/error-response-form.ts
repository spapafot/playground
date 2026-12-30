import { errorsOfChanges, reapplyFields } from '../../../utils/edited-form';
import type { ErrorResponse } from '../cloudfront-types';

const DEFAULT_MIN_TTL = '10';

/** The status codes that the console calls by their names, too. */
export const STATUS_LABELS: Readonly<Record<string, string>> = {
  200: '200: OK',
  400: '400: Bad Request',
  403: '403: Forbidden',
  404: '404: Not Found',
  405: '405: Method Not Allowed',
  414: '414: Request-URI Too Long',
  416: '416: Requested Range Not Satisfiable',
  500: '500: Internal Server Error',
  501: '501: Not Implemented',
  502: '502: Bad Gateway',
  503: '503: Service Unavailable',
  504: '504: Gateway Timeout',
};

export const RESPONSE_CODES = Object.keys(STATUS_LABELS);
export const ERROR_CODES = RESPONSE_CODES.filter((code) => code !== '200');

export interface ErrorResponseValues {
  errorCode: string;
  minTtl: string;
  isCustomized: boolean;
  pagePath: string;
  responseCode: string;
}

export type ErrorResponseErrors = Partial<
  Record<'errorCode' | 'minTtl' | 'pagePath' | 'responseCode', string>
>;

export function toErrorResponseValues(response: ErrorResponse | undefined): ErrorResponseValues {
  return {
    errorCode: response ? String(response.errorCode) : '',
    minTtl: response ? String(response.minTtl) : DEFAULT_MIN_TTL,
    isCustomized: response?.pagePath != null,
    pagePath: response?.pagePath ?? '',
    responseCode: response?.responseCode ?? '',
  };
}

export function fromErrorResponseValues(values: ErrorResponseValues): ErrorResponse {
  return {
    errorCode: Number(values.errorCode),
    minTtl: Number(values.minTtl),
    pagePath: values.isCustomized ? values.pagePath.trim() : null,
    responseCode: values.isCustomized ? values.responseCode : null,
  };
}

export function validateErrorResponse(
  values: ErrorResponseValues,
  opened: ErrorResponseValues | undefined,
): ErrorResponseErrors {
  const errors: ErrorResponseErrors = {
    ...(!values.errorCode && { errorCode: 'Choose the error code.' }),
    ...(!/^\d+$/.test(values.minTtl.trim()) && { minTtl: 'Enter a whole number of seconds.' }),
    ...(values.isCustomized &&
      !values.pagePath.trim().startsWith('/') && {
        pagePath: 'Enter a path that starts with a slash, such as /errors/404.html.',
      }),
    ...(values.isCustomized &&
      !values.responseCode && { responseCode: 'Choose the response code.' }),
  };
  return errorsOfChanges(errors, values, opened, {
    pagePath: ['pagePath', 'isCustomized'],
    responseCode: ['responseCode', 'isCustomized'],
  });
}

export function reapplyErrorResponse(
  opened: ErrorResponseValues,
  current: ErrorResponseValues,
  reopened: ErrorResponseValues,
): ErrorResponseValues {
  return reapplyFields(opened, current, reopened, [['isCustomized', 'pagePath', 'responseCode']]);
}
