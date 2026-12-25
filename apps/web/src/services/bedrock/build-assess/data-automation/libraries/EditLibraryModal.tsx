import FormField from '@cloudscape-design/components/form-field';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { dialogFailure } from '../../../../../components/dialog-failure';
import { FormModal } from '../../../../../components/FormModal';
import { useNotifications } from '../../../../../shell/notifications';
import { DESCRIPTION_CONSTRAINT, validateDescription } from './library-form';
import { useUpdateLibraryDescription } from './library-queries';
import type { Library } from './library-types';

interface EditLibraryModalProps {
  library: Library;
  onDismiss: () => void;
}

/** The description is all that Bedrock can change. Mount it only while it is open. */
export function EditLibraryModal({ library, onDismiss }: EditLibraryModalProps) {
  const { notify } = useNotifications();
  const updateDescription = useUpdateLibraryDescription(library.arn);
  // A refetch while the dialog is open must not count as what the user saw
  const [openedWith] = useState(library.description ?? '');
  const [description, setDescription] = useState(openedWith);
  const error = validateDescription(description);

  function save(): void {
    if (error) return;
    if (description === openedWith) {
      onDismiss();
      return;
    }
    updateDescription.mutate(description.trim(), {
      onSuccess: () => {
        notify({ type: 'success', content: `Library ${library.name} updated.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Edit library"
      saving={updateDescription.isPending}
      error={dialogFailure(updateDescription.error, 'Failed to update library')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <FormField
        label={
          <>
            Description - <i>optional</i>
          </>
        }
        constraintText={DESCRIPTION_CONSTRAINT}
        errorText={error}
      >
        <Textarea
          value={description}
          ariaLabel="Description"
          placeholder="Enter a description"
          invalid={error !== null}
          onChange={({ detail }) => setDescription(detail.value)}
        />
      </FormField>
    </FormModal>
  );
}
