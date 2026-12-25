import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { lambdaPaths } from '../lambda-paths';
import { usePublishVersion } from '../lambda-queries';

export interface PublishVersionModalProps {
  functionName: string;
  onDismiss: () => void;
}

export function PublishVersionModal({ functionName, onDismiss }: PublishVersionModalProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const publishVersion = usePublishVersion(functionName);
  const [description, setDescription] = useState('');

  function publish(): void {
    if (publishVersion.isPending) return;
    publishVersion.mutate(description, {
      onSuccess: (published) => {
        notify({
          type: 'success',
          content: `Successfully created version ${published.version} of function ${functionName}.`,
        });
        onDismiss();
        navigate(lambdaPaths.version(functionName, published.version));
      },
    });
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    publish();
  }

  return (
    <FormModal
      header="Publish new version from $LATEST"
      saveLabel="Publish"
      saving={publishVersion.isPending}
      error={dialogFailure(publishVersion.error, 'Failed to publish a new version')}
      onSave={publish}
      onDismiss={onDismiss}
    >
      <form onSubmit={submit}>
        <SpaceBetween size="m">
          <Box variant="p">
            Publishing a new version saves a snapshot of the code and the configuration of the
            $LATEST version. You need to deploy code changes in $LATEST before you can create a new
            version. Any triggers you added to the function are not saved to the new version. You
            can&apos;t change the new version&apos;s code. Choose Publish to confirm.
          </Box>
          <FormField
            label={
              <span>
                Version description - <i>optional</i>
              </span>
            }
          >
            <Input
              value={description}
              ariaLabel="Version description"
              onChange={({ detail }) => setDescription(detail.value)}
            />
          </FormField>
        </SpaceBetween>
      </form>
    </FormModal>
  );
}
