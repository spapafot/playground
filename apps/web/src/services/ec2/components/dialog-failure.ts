import type { ApiError } from '../../../api/client';
import { describeFailure, type FailureMessage } from '../../../shell/notifications';

/** Why a dialog's request failed, for the `error` of its FormModal. */
export function dialogFailure(error: ApiError | null, header: string): FailureMessage | undefined {
  return error ? describeFailure(error, header) : undefined;
}
