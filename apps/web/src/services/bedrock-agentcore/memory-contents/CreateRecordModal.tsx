import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import type { MemoryStrategy } from '../identity-memory/identity-memory-types';
import {
  NAMESPACE_CONSTRAINT,
  validateNamespace,
  validateRecordText,
} from './memory-contents-form';
import { useCreateRecord } from './memory-contents-queries';

const NO_STRATEGY = { value: '', label: 'No strategy' };

interface CreateRecordModalProps {
  memoryId: string;
  strategies: readonly MemoryStrategy[];
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function CreateRecordModal({ memoryId, strategies, onDismiss }: CreateRecordModalProps) {
  const { notify } = useNotifications();
  const createRecord = useCreateRecord(memoryId);
  const [text, setText] = useState('');
  const [namespace, setNamespace] = useState('');
  const [strategyId, setStrategyId] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = { text: validateRecordText(text), namespace: validateNamespace(namespace) };
  const shownErrors = hasSubmitted ? errors : undefined;
  const options = [NO_STRATEGY, ...strategies.map(({ id, name }) => ({ value: id, label: name }))];

  function save(): void {
    setHasSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    createRecord.mutate(
      { text, namespace: namespace.trim(), ...(strategyId ? { strategyId } : {}) },
      {
        onSuccess: ({ id }) => {
          notify({ type: 'success', content: `Memory record ${id} was created.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Create memory record"
      saveLabel="Create memory record"
      saving={createRecord.isPending}
      error={dialogFailure(createRecord.error, 'Failed to create memory record')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Content"
          description="What the agent has to remember."
          errorText={shownErrors?.text}
        >
          <Textarea value={text} onChange={({ detail }) => setText(detail.value)} />
        </FormField>
        <FormField
          label="Namespace"
          description="Where the record belongs, such as /users/user-1/."
          constraintText={NAMESPACE_CONSTRAINT}
          errorText={shownErrors?.namespace}
        >
          <Input value={namespace} onChange={({ detail }) => setNamespace(detail.value)} />
        </FormField>
        <FormField
          label={
            <>
              Strategy - <i>optional</i>
            </>
          }
        >
          <Select
            selectedOption={options.find(({ value }) => value === strategyId) ?? null}
            options={options}
            onChange={({ detail }) => setStrategyId(detail.selectedOption.value ?? '')}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
