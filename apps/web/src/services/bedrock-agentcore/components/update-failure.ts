import { type ApiError, isNotFound } from '../../../api/client';
import { describeFailure, type FailureMessage } from '../../../shell/notifications';

/**
 * Why a save of `resource` ("agent support") failed. The service answers a resource that was
 * deleted meanwhile with a text about its own identifiers, so that case is said in plain words.
 */
export function updateFailure(error: ApiError, resource: string): FailureMessage {
  const header = `Failed to update ${resource}`;
  if (!isNotFound(error)) return describeFailure(error, header);
  return {
    type: 'error',
    header,
    content: 'Nothing was saved. It was deleted since you opened this page.',
  };
}
