import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { lambdaPaths } from '../lambda-paths';
import { usePublishVersion } from '../lambda-queries';

export interface PublishVersionModalProps {
  functionName: string;
  onDismiss: () => void;
}

export function PublishVersionModal({ functionName, onDismiss }: PublishVersionModalProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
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
        navigate(lambdaPaths.version(functionName, published.version));
      },
      onError: (error) => reportError(error, 'Failed to publish a new version'),
      onSettled: onDismiss,
    });
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    publish();
  }

  return (
    <Modal
      visible
      header="Publish new version from $LATEST"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={publishVersion.isPending} onClick={publish}>
              Publish
            </Button>
          </SpaceBetween>
        </Box>
      }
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
    </Modal>
  );
}
