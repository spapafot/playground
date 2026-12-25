import { type ApiError, isNotFound } from '../../../api/client';
import { RoleLeftBehindError } from '../../../components/save-with-service-role';
import {
  describeFailure,
  type FailureMessage,
  useNotifications,
} from '../../../shell/notifications';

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

/**
 * For the onError of an edit form. A save that was refused because of a change elsewhere is shown
 * in the form itself, but a new service role that stayed behind is not.
 */
export function useReportUpdateFailure(resource: string) {
  const { notify } = useNotifications();
  return (error: ApiError, isShownInForm: boolean): void => {
    if (!isShownInForm) notify(updateFailure(error, resource));
    else if (error instanceof RoleLeftBehindError) {
      notify({ type: 'warning', content: error.leftover });
    }
  };
}
