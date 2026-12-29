import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../../../components/dialog-failure';
import { FormModal } from '../../../../../components/FormModal';
import { useNotifications } from '../../../../../shell/notifications';
import { refusedLocation } from '../../../components/refused-location';
import { useDeleteVocabulary } from './library-queries';
import type { Library } from './library-types';
import { OutputLocationField } from './OutputLocationField';
import { lastOutputUri, locationError, validateOutputUri } from './vocabulary-form';

interface DeleteVocabularyModalProps {
  library: Library;
  vocabularyId: string;
  onDismiss: () => void;
}

/** Built without a capture. Deleting a list is an ingestion job too. Mount it only while open. */
export function DeleteVocabularyModal({
  library,
  vocabularyId,
  onDismiss,
}: DeleteVocabularyModalProps) {
  const { notify } = useNotifications();
  const deleteVocabulary = useDeleteVocabulary(library.arn, vocabularyId);
  const [outputUri, setOutputUri] = useState(() => lastOutputUri(library));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const refused = refusedLocation(deleteVocabulary.error, deleteVocabulary.variables);

  function confirm(): void {
    setHasSubmitted(true);
    if (validateOutputUri(outputUri)) return;
    deleteVocabulary.mutate(outputUri, {
      onSuccess: () => {
        notify({
          type: 'info',
          content: `Custom vocabulary update in progress. An ingestion job deletes the list ${vocabularyId}.`,
        });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Delete custom vocabulary list"
      saveLabel="Delete"
      saving={deleteVocabulary.isPending}
      error={
        refused
          ? undefined
          : dialogFailure(deleteVocabulary.error, 'Failed to delete custom vocabulary list')
      }
      onSave={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <Box>
          Delete the custom vocabulary list <b>{vocabularyId}</b> and all its phrases? You
          can&apos;t undo this action.
        </Box>
        <OutputLocationField
          value={outputUri}
          errorText={(hasSubmitted && locationError(outputUri, refused)) || undefined}
          onChange={setOutputUri}
        />
      </SpaceBetween>
    </FormModal>
  );
}
