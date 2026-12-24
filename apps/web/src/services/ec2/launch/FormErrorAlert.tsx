import Alert from '@cloudscape-design/components/alert';
import type { Ref } from 'react';

interface FormErrorAlertProps {
  message: string;
  /** From useAlertFocus. */
  ref: Ref<HTMLDivElement>;
}

/** An error of the whole form, at its top. */
export function FormErrorAlert({ message, ref }: FormErrorAlertProps) {
  return (
    <div ref={ref} tabIndex={-1}>
      <Alert type="error">{message}</Alert>
    </div>
  );
}
