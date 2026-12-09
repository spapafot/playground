import { useSyncExternalStore } from 'react';

import { Icon } from './Icon';
import {
  dismissAmplifyToast,
  getAmplifyToast,
  showAmplifyToast,
  subscribeToAmplifyToast,
  type AmplifyToastInput,
} from './toast-store';

export interface AmplifyToastApi {
  /** Shows a toast. It survives navigation to another Amplify page and hides by itself. */
  show: (toast: AmplifyToastInput) => void;
  dismiss: () => void;
}

const TOAST_API: AmplifyToastApi = { show: showAmplifyToast, dismiss: dismissAmplifyToast };

/** The console's notification at the bottom right, for example after "Delete app". */
export function useAmplifyToast(): AmplifyToastApi {
  return TOAST_API;
}

/**
 * Renders the current toast. AmplifyRoot includes it, so pages never render it themselves.
 * The region stays mounted so screen readers announce a toast when it appears.
 */
export function ToastRegion() {
  const toast = useSyncExternalStore(subscribeToAmplifyToast, getAmplifyToast, getAmplifyToast);
  return (
    <div className="playground-amplify-toast-region">
      {toast && (
        <div
          key={toast.id}
          className={`playground-amplify-toast playground-amplify-toast--${toast.type}`}
          role={toast.type === 'error' ? 'alert' : 'status'}
        >
          <span className="playground-amplify-toast__icon">
            <Icon name={toast.type === 'error' ? 'circle-x' : 'circle-check'} size={24} />
          </span>
          <div className="playground-amplify-toast__message">{toast.message}</div>
          <button
            type="button"
            className="playground-amplify-toast__close"
            aria-label="Close notification"
            onClick={dismissAmplifyToast}
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
