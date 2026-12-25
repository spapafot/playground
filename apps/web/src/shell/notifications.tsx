import type { FlashbarProps } from '@cloudscape-design/components/flashbar';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { isUnsupported, type ApiError } from '../api/client';

export interface NotificationInput {
  type: FlashbarProps.Type;
  content: ReactNode;
  header?: ReactNode;
  /** A button shown inside the notification, for example "View details". */
  action?: ReactNode;
  /** Notifications that share an id replace each other instead of stacking. */
  id?: string;
}

interface NotificationsContextValue {
  items: FlashbarProps.MessageDefinition[];
  notify: (notification: NotificationInput) => void;
  dismissStale: () => void;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<FlashbarProps.MessageDefinition[]>([]);
  // Ids of the notifications that have already followed the user to another page.
  const carriedOverIdsRef = useRef(new Set<string>());

  const dismiss = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    ({ type, content, header, action, id = crypto.randomUUID() }: NotificationInput) => {
      const item: FlashbarProps.MessageDefinition = {
        id,
        type,
        content,
        header,
        action,
        dismissible: true,
        dismissLabel: 'Dismiss notification',
        onDismiss: () => dismiss(id),
      };
      carriedOverIdsRef.current.delete(id);
      setItems((current) => [item, ...current.filter((existing) => existing.id !== id)]);
    },
    [dismiss],
  );

  const dismissStale = useCallback(() => {
    const carriedOverIds = carriedOverIdsRef.current;
    setItems((current) => {
      const remaining = current.filter((item) => !item.id || !carriedOverIds.has(item.id));
      const remainingIds = remaining.flatMap((item) => (item.id ? [item.id] : []));
      carriedOverIdsRef.current = new Set(remainingIds);
      return remaining.length === current.length ? current : remaining;
    });
  }, []);

  const value = useMemo(() => ({ items, notify, dismissStale }), [items, notify, dismissStale]);

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

function useNotificationsContext(): NotificationsContextValue {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error('useNotifications must be used inside NotificationsProvider');
  }
  return context;
}

export function useNotifications(): Pick<NotificationsContextValue, 'notify'> {
  const { notify } = useNotificationsContext();
  return useMemo(() => ({ notify }), [notify]);
}

export function useNotificationItems(): FlashbarProps.MessageDefinition[] {
  return useNotificationsContext().items;
}

/**
 * Call on every page change. A notification survives one navigation, so a result such as
 * "Queue created" is still visible on the page the action leads to, and is removed on the
 * navigation after that.
 */
export function useDismissStaleNotifications(): () => void {
  return useNotificationsContext().dismissStale;
}

export interface FailureMessage {
  type: 'error' | 'info';
  header: string;
  content: string;
}

/**
 * The texts of a failed action. Operations the emulator has not implemented get the standard
 * informational wording instead of an error.
 */
export function describeFailure(
  error: Pick<Error, 'message'>,
  failureHeader: string,
): FailureMessage {
  const unsupported = isUnsupported(error);
  return {
    type: unsupported ? 'info' : 'error',
    header: unsupported ? 'Not supported by the emulator' : failureHeader,
    content: error.message,
  };
}

/** Reports a failed action as a flash message. */
export function useReportError(): (error: ApiError, failureHeader: string) => void {
  const { notify } = useNotifications();
  return useCallback(
    (error: ApiError, failureHeader: string) => notify(describeFailure(error, failureHeader)),
    [notify],
  );
}

const COMING_SOON_MESSAGE = 'Coming in the next phase';

/** Single place for actions that wait on reference captures before they are built. */
export function useComingSoon(): (featureName: string) => void {
  const { notify } = useNotifications();
  return useCallback(
    (featureName: string) => {
      notify({
        id: `coming-soon-${featureName}`,
        type: 'info',
        header: featureName,
        content: COMING_SOON_MESSAGE,
      });
    },
    [notify],
  );
}
