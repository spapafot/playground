import Alert from '@cloudscape-design/components/alert';

import type { ApiError } from '../../../api/client';
import { FormModal } from '../../../components/FormModal';
import { LoadingState } from '../../../components/LoadingState';

interface LoadingModalProps {
  /** The header of the dialog that opens once the data is there. */
  header: string;
  /** What is loading, for example "the tags". */
  subject: string;
  error: ApiError | null;
  onDismiss: () => void;
}

/** Stands in for a dialog until the settings that it edits are loaded, or says why they are not. */
export function LoadingModal({ header, subject, error, onDismiss }: LoadingModalProps) {
  return (
    <FormModal
      header={header}
      saving={!error}
      saveDisabled={error !== null}
      onSave={() => {}}
      onDismiss={onDismiss}
    >
      {error ? (
        <Alert type="error" header={`Failed to load ${subject}`}>
          {error.message}
        </Alert>
      ) : (
        <LoadingState text={`Loading ${subject}`} />
      )}
    </FormModal>
  );
}
