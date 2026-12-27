import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { NAME_CONSTRAINT, suggestCopyName, validateFlowName } from './flow-form';
import { useDuplicateFlow } from './flow-queries';

interface DuplicateFlowModalProps {
  flow: { id: string; name: string };
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DuplicateFlowModal({ flow, onDismiss }: DuplicateFlowModalProps) {
  const { notify } = useNotifications();
  const duplicateFlow = useDuplicateFlow(flow.id);
  const [name, setName] = useState(() => suggestCopyName(flow.name));
  const nameError = validateFlowName(name);

  function duplicate(): void {
    if (nameError) return;
    duplicateFlow.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Flow ${flow.name} duplicated as ${name}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Duplicate flow"
      saveLabel="Duplicate"
      saving={duplicateFlow.isPending}
      error={dialogFailure(duplicateFlow.error, 'Failed to duplicate flow')}
      onSave={duplicate}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box>
          {`Copies the working draft of ${flow.name} with its description, service role and KMS key. Versions, aliases and tags are not copied.`}
        </Box>
        <FormField label="Name" constraintText={NAME_CONSTRAINT} errorText={nameError}>
          <Input value={name} onChange={({ detail }) => setName(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
