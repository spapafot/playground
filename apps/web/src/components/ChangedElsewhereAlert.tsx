import Alert from '@cloudscape-design/components/alert';
import type { ReactNode } from 'react';

interface ChangedElsewhereAlertProps {
  /** Starts the title, for example "The replication rules". */
  setting: string;
  /** What the next save does. */
  children: ReactNode;
}

/**
 * Shown when a save was refused because the setting changed since the page loaded it. On a page it
 * stands above the buttons, as the top of a long form is out of sight after a save.
 */
export function ChangedElsewhereAlert({ setting, children }: ChangedElsewhereAlertProps) {
  return (
    <Alert type="warning" header={`${setting} changed since you opened this page`}>
      Nothing was saved. What you entered is still here. {children}
    </Alert>
  );
}
