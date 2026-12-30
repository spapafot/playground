import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { validateTags } from '../../../utils/tags';
import { cloudFrontApi } from '../cloudfront-api';
import { useDistributionChange } from '../cloudfront-queries';
import type { DistributionDetail, Tags } from '../cloudfront-types';

const NAME_TAG = 'Name';

interface EditNameModalProps {
  distribution: DistributionDetail;
  onDismiss: () => void;
}

/** Built without a capture. The name is a tag. Mount the dialog only while it is open. */
export function EditNameModal({ distribution, onDismiss }: EditNameModalProps) {
  const { notify } = useNotifications();
  // A refetch while the dialog is open must not count as what the user saw
  const [loaded] = useState(distribution.tags);
  const [name, setName] = useState(loaded[NAME_TAG] ?? '');
  const save = useDistributionChange((newName: string) => {
    const tags: Tags = { ...loaded, [NAME_TAG]: newName };
    if (!newName) delete tags[NAME_TAG];
    return cloudFrontApi.updateTags(distribution.id, { tags, loaded });
  });
  const error = validateTags([{ key: NAME_TAG, value: name.trim() }])[0];

  function submit(): void {
    if (error) return;
    save.mutate(name.trim(), {
      onSuccess: () => {
        notify({ type: 'success', content: 'The name of the distribution was updated.' });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Edit name"
      saving={save.isPending}
      error={dialogFailure(save.error, 'Failed to update the name')}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <FormField
        label="Distribution name"
        description="The name is stored in the tag Name. Without a name, the tag is removed."
        errorText={error}
      >
        <Input value={name} onChange={({ detail }) => setName(detail.value)} />
      </FormField>
    </FormModal>
  );
}
