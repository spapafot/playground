import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';

import { isUnsupported, type ApiError } from '../api/client';

interface ResourceErrorAlertProps {
  error: ApiError;
  /** Plural resource name used in the header, for example "buckets". */
  resourceLabel: string;
  onRetry: () => void;
}

export function ResourceErrorAlert({ error, resourceLabel, onRetry }: ResourceErrorAlertProps) {
  if (isUnsupported(error)) {
    return (
      <Alert type="info" header="Not supported by the emulator">
        {error.message}
      </Alert>
    );
  }
  return (
    <Alert
      type="error"
      header={`Failed to load ${resourceLabel}`}
      action={<Button onClick={onRetry}>Retry</Button>}
    >
      {error.message}
    </Alert>
  );
}
