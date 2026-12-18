import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useChangeBucketSetting } from '../use-save-bucket-setting';
import { metadataTablesApi } from './metadata-tables-api';

/** "Delete" in the Metadata configuration header, with its typed confirmation. */
export function DeleteMetadataButton({ bucketName }: { bucketName: string }) {
  const [isConfirming, setIsConfirming] = useState(false);
  const { save, isSaving, errorText } = useChangeBucketSetting<void>({
    bucketName,
    save: () => metadataTablesApi.delete(bucketName),
    successText: 'Successfully deleted metadata configuration.',
    onSaved: () => setIsConfirming(false),
  });

  return (
    <>
      <Button ariaLabel="Delete metadata configuration" onClick={() => setIsConfirming(true)}>
        Delete
      </Button>
      {isConfirming && (
        <TypedConfirmationModal
          visible
          title="Delete metadata configuration"
          confirmationText="delete"
          fieldLabel="To confirm deletion, enter delete in the text input field."
          confirmLabel="Delete"
          loading={isSaving}
          onConfirm={() => save()}
          onDismiss={() => setIsConfirming(false)}
        >
          <SpaceBetween size="m">
            <div>
              S3 stops updating the metadata tables of the bucket &quot;{bucketName}&quot;. The
              tables themselves stay in the AWS managed table bucket. Delete them there before you
              create a new metadata configuration.
            </div>
            {errorText && (
              <Alert type="error" header="Failed to delete metadata configuration">
                {errorText}
              </Alert>
            )}
          </SpaceBetween>
        </TypedConfirmationModal>
      )}
    </>
  );
}
