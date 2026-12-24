import Alert from '@cloudscape-design/components/alert';
import { useEffect, useRef } from 'react';

import type { FailureMessage } from '../shell/notifications';

/**
 * Why the request of a dialog failed. Stands inside the dialog, as a flash message would be behind
 * it. Comes into view by itself, because the dialog can be longer than the window.
 */
export function DialogError({ error }: { error: FailureMessage }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest' });
  }, [error.content]);
  return (
    <div ref={ref} role="alert">
      <Alert type={error.type} header={error.header}>
        {error.content}
      </Alert>
    </div>
  );
}
