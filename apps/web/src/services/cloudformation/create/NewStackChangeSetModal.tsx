import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { cloudformationPaths } from '../cloudformation-paths';
import { useCreateStackChangeSet } from '../cloudformation-queries';
import type { CreateStackInput } from '../cloudformation-types';
import { useClientRequestToken } from '../dialogs/stack-dialog';
import { suggestChangeSetName, validateDescription, validateName } from '../form/names';

interface NewStackChangeSetModalProps {
  stackInput: Omit<CreateStackInput, 'clientRequestToken'>;
  onDismiss: () => void;
}

/** The settings that a change set has no place for, by the labels of the form. */
function settingsLeftOut(stack: NewStackChangeSetModalProps['stackInput']): string[] {
  return [
    stack.stackPolicy !== undefined && 'Stack policy',
    stack.timeoutInMinutes !== undefined && 'Timeout',
    stack.terminationProtection && 'Termination protection',
    stack.retainExceptOnCreate && 'Delete newly created resources during a rollback',
  ].filter((label) => label !== false);
}

/** "Create change set" on the review page: a preview of the stack before it exists. */
export function NewStackChangeSetModal({ stackInput, onDismiss }: NewStackChangeSetModalProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createChangeSet = useCreateStackChangeSet();
  const clientRequestToken = useClientRequestToken();
  const [name, setName] = useState(() => suggestChangeSetName(stackInput.name));
  const [description, setDescription] = useState('');
  const [showsErrors, setShowsErrors] = useState(false);
  const nameError = validateName(name, 'change set');
  const descriptionError = validateDescription(description);
  const leftOut = settingsLeftOut(stackInput);

  function create(): void {
    setShowsErrors(true);
    if (nameError || descriptionError) return;
    const {
      name: stackName,
      template,
      parameters,
      tags,
      capabilities,
      roleArn,
      notificationArns,
      rollbackConfiguration,
      disableRollback,
    } = stackInput;
    createChangeSet.mutate(
      {
        stackName,
        name,
        template,
        parameters,
        tags,
        capabilities,
        notificationArns,
        rollbackConfiguration,
        disableRollback,
        includeNestedStacks: false,
        clientRequestToken,
        ...(roleArn && { roleArn }),
        ...(description && { description }),
      },
      {
        onSuccess: ({ id, stackId }) => {
          notify({ type: 'success', content: `Change set ${name} was requested.` });
          navigate(cloudformationPaths.changeSet(stackId, id));
        },
      },
    );
  }

  return (
    <FormModal
      header="Create change set"
      saving={createChangeSet.isPending}
      saveLabel="Create change set"
      error={dialogFailure(createChangeSet.error, 'Failed to create the change set')}
      onSave={create}
      onDismiss={() => {
        if (!createChangeSet.isPending) onDismiss();
      }}
    >
      <SpaceBetween size="l">
        <FormField
          label="Change set name"
          constraintText="Change set name can include letters (A-Z and a-z), numbers (0-9), and hyphens."
          errorText={showsErrors ? nameError : null}
        >
          <Input
            value={name}
            placeholder="Enter a change set name"
            autoComplete={false}
            onChange={({ detail }) => setName(detail.value)}
          />
        </FormField>
        <FormField
          label={
            <>
              Change set description - <i>optional</i>
            </>
          }
          errorText={showsErrors ? descriptionError : null}
        >
          <Textarea
            value={description}
            placeholder="Describe the details of your change set."
            onChange={({ detail }) => setDescription(detail.value)}
          />
        </FormField>
        {leftOut.length > 0 && (
          <Alert type="warning" header="A change set does not keep these settings">
            {leftOut.join(', ')}. To use them, choose Submit on the review page instead.
          </Alert>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
