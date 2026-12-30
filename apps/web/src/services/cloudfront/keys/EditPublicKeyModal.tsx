import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useEditForm } from '../../../api/use-edit-form';
import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { cloudFrontKeys, useCloudFrontChange } from '../cloudfront-queries';
import type { PublicKeyDetail } from '../cloudfront-types';
import { descriptionError } from './key-form';
import { KEY_CHANGE_KEYS, updatePublicKey } from './key-queries';

interface EditPublicKeyModalProps {
  /** As it is when the dialog opens. */
  publicKey: PublicKeyDetail;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function EditPublicKeyModal({ publicKey, onDismiss }: EditPublicKeyModalProps) {
  const { id, name } = publicKey;
  const { notify } = useNotifications();
  const form = useEditForm(
    cloudFrontKeys.publicKey(id),
    publicKey,
    ({ description }) => ({ description }),
    { describe: ({ description }) => ({ Description: description }) },
  );
  const { values, opened } = form;
  const update = useCloudFrontChange(
    (description: string) => updatePublicKey(id, { description, loaded: opened }),
    KEY_CHANGE_KEYS,
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isChanged = values.description !== opened.description;
  const error = isChanged ? descriptionError(values.description) : undefined;

  function save(): void {
    setHasSubmitted(true);
    if (error) return;
    if (!isChanged) {
      onDismiss();
      return;
    }
    update.mutate(values.description, {
      onSuccess: () => {
        notify({ type: 'success', content: `Public key ${name} was updated.` });
        onDismiss();
      },
      onError: (failure) => form.reloadAfter(failure),
    });
  }

  return (
    <FormModal
      header="Edit public key"
      saving={update.isPending}
      error={saveFailure(update.error, 'Failed to update public key')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Description - optional"
          description="Enter, update, or remove the description for this public key."
          errorText={hasSubmitted ? error : undefined}
        >
          <Input
            value={values.description}
            onChange={({ detail }) => form.change({ description: detail.value })}
          />
        </FormField>
        {form.hasChanged && (
          <ChangedFieldsAlert setting="The public key" replaced={form.replaced} />
        )}
      </SpaceBetween>
    </FormModal>
  );
}
