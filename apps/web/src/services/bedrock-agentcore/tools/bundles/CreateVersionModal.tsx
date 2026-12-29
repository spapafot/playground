import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { FormModal } from '../../../../components/FormModal';
import { EMPTY_VALUE } from '../../../../config';
import { branchLabel } from './bundle-branches';

interface CreateVersionModalProps {
  branchName: string | null;
  commitMessage: string;
  errorText: string | null;
  isSaving: boolean;
  onChange: (commitMessage: string) => void;
  onSave: () => void;
  onDismiss: () => void;
}

/** The last step of a change to a bundle. The console can also make a new branch here. */
export function CreateVersionModal({
  branchName,
  commitMessage,
  errorText,
  isSaving,
  onChange,
  onSave,
  onDismiss,
}: CreateVersionModalProps) {
  return (
    <FormModal
      header="Create new version in a branch"
      saveLabel="Create"
      saving={isSaving}
      onSave={onSave}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <Box>A new version of the configuration bundle will be created with your changes.</Box>
        <div>
          <Box variant="awsui-key-label">Current branch</Box>
          <Box>{branchName ? branchLabel(branchName) : EMPTY_VALUE}</Box>
        </div>
        <FormField
          label="Commit message"
          constraintText="The commit message can have up to 500 characters."
          errorText={errorText ?? undefined}
        >
          <Input value={commitMessage} onChange={({ detail }) => onChange(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
