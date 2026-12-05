import { ApiError, isNotFound } from '../../api/client';

/**
 * True when a detail page's resource does not exist: a 404, or a 400 ValidationException,
 * which the emulator answers when the id in the URL cannot even be a valid id (for example
 * /bedrock/knowledge-bases/bad). Use it only for the errors of read queries.
 */
export function isMissingResource(error: unknown): boolean {
  return (
    isNotFound(error) ||
    (error instanceof ApiError && error.status === 400 && error.code === 'ValidationException')
  );
}
