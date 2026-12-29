import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { descriptionError } from '../description-limit';
import { usePublishVersion } from '../stepfunctions-queries';

interface PublishVersionModalProps {
  stateMachineName: string;
  onDismiss: () => void;
}

/** Mount it only while it is open. Built without a capture, with the labels of the AWS guide. */
export function PublishVersionModal({ stateMachineName, onDismiss }: PublishVersionModalProps) {
  const { notify } = useNotifications();
  const publish = usePublishVersion(stateMachineName);
  const [description, setDescription] = useState('');
  const errorText = descriptionError(description);

  function save(): void {
    if (errorText) return;
    publish.mutate(description, {
      onSuccess: ({ version }) => {
        notify({
          type: 'success',
          content: `Version ${version} of ${stateMachineName} holds the latest revision.`,
        });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Publish version"
      saveLabel="Publish"
      saving={publish.isPending}
      error={dialogFailure(publish.error, 'Failed to publish the version')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <div>
          A version is an immutable snapshot of the latest revision of {stateMachineName}. When
          nothing changed since the last version, Step Functions publishes no new one.
        </div>
        <FormField
          label={
            <>
              Description - <i>optional</i>
            </>
          }
          errorText={errorText}
        >
          <Textarea value={description} onChange={({ detail }) => setDescription(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
