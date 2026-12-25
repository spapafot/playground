import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure } from '../../../api/use-loaded-state';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { DeleteResourceModal } from '../shared/DeleteResourceModal';
import {
  useBlockPublicAccess,
  useCreateAnalyzer,
  useDeleteAnalyzer,
} from './access-analyzer-queries';
import { analyzerNameError } from './access-analyzer-text';

interface ModalProps {
  onDismiss: () => void;
}

/** The IAM console suggests the same kind of name. */
function suggestAnalyzerName(): string {
  return `ConsoleAnalyzer-${crypto.randomUUID()}`;
}

export function CreateAnalyzerModal({ onDismiss }: ModalProps) {
  const { notify } = useNotifications();
  const createAnalyzer = useCreateAnalyzer();
  const [name, setName] = useState(suggestAnalyzerName);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const nameError = analyzerNameError(name);

  function create(): void {
    setIsSubmitted(true);
    if (nameError) return;
    createAnalyzer.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully created analyzer "${name}"` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      size="large"
      header="Create analyzer"
      saveLabel="Create analyzer"
      error={saveFailure(createAnalyzer.error, 'Failed to create analyzer')}
      saving={createAnalyzer.isPending}
      onSave={create}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <span>
          The analyzer uses your account as the zone of trust. It reports every bucket that someone
          outside the account can access. An account has one such analyzer in each Region.
        </span>
        <FormField label="Name" errorText={isSubmitted ? nameError : undefined}>
          <Input value={name} onChange={({ detail }) => setName(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

export function DeleteAnalyzerModal({
  analyzerName,
  onDismiss,
}: ModalProps & { analyzerName: string }) {
  const deleteAnalyzer = useDeleteAnalyzer();

  return (
    <DeleteResourceModal
      resourceType="analyzer"
      resourceName={analyzerName}
      mutation={deleteAnalyzer}
      input={analyzerName}
      onDismiss={onDismiss}
    >
      Deleting the analyzer also deletes its findings. Your buckets and their policies stay as they
      are.
    </DeleteResourceModal>
  );
}

export function BlockPublicAccessModal({
  bucketName,
  onDismiss,
}: ModalProps & { bucketName: string }) {
  const blockPublicAccess = useBlockPublicAccess();

  return (
    <DeleteResourceModal
      resourceType="all public access"
      verb="Block"
      resourceName="confirm"
      successMessage={`Successfully blocked all public access to bucket "${bucketName}"`}
      mutation={blockPublicAccess}
      input={bucketName}
      onDismiss={onDismiss}
    >
      This turns on the four Block Public Access settings of {bucketName}. Applications that need
      public access to the bucket stop working. The finding stays in the list while the bucket
      policy allows public access.
    </DeleteResourceModal>
  );
}
