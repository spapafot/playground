import { ApiError } from './client';

const VALIDATION_ERROR_CODE = 'VALIDATION_ERROR';
const ISSUE_SEPARATOR = '; ';

/**
 * What the API says about one field of a request. Its validation errors list
 * "<path of the field>: <message>", and a form shows the message at that field, without the path.
 */
export function fieldErrorOf(error: unknown, path: string): string | undefined {
  if (!(error instanceof ApiError) || error.code !== VALIDATION_ERROR_CODE) return undefined;
  const prefix = `${path}: `;
  return error.message
    .split(ISSUE_SEPARATOR)
    .find((issue) => issue.startsWith(prefix))
    ?.slice(prefix.length);
}
