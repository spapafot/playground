import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { ResourceNotFound } from '../components/ResourceNotFound';
import { identityMemoryPaths } from '../identity-memory-paths';
import { useMemory, useUpdateMemory } from '../identity-memory-queries';
import type { Memory } from '../identity-memory-types';
import {
  hasMemoryFormErrors,
  type MemoryFormValues,
  toUpdateMemoryInput,
  validateMemoryForm,
  valuesFromMemory,
} from './memory-form';
import { MemoryFields } from './MemoryFields';

function EditForm({ memory }: { memory: Memory }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateMemory = useUpdateMemory(memory.id);
  // The form keeps what was loaded first; the page's polling must not reset the user's edits
  const [values, setValues] = useState<MemoryFormValues>(() => valuesFromMemory(memory));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateMemoryForm(values, memory);
  const detailsPath = identityMemoryPaths.memoryDetails(memory.id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasMemoryFormErrors(errors)) return;
    updateMemory.mutate(toUpdateMemoryInput(values, memory), {
      onSuccess: () => {
        notify({ type: 'success', content: `Memory ${memory.name} is being updated.` });
        navigate(detailsPath);
      },
      onError: (error) => reportError(error, `Failed to update memory ${memory.name}`),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit {memory.name}</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateMemory.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <MemoryFields
          values={values}
          errors={hasSubmitted ? errors : null}
          onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
          isEdit
        />
      </Form>
    </form>
  );
}

/** Built without a capture: description, expiry and the strategies, in one UpdateMemory. */
export function EditMemoryPage() {
  const { memoryId = '' } = useParams();
  const { data: memory, error, isPending, refetch } = useMemory(memoryId);

  if (isNotFound(error)) {
    return (
      <ResourceNotFound
        resourceLabel="Memory"
        id={memoryId}
        backHref={identityMemoryPaths.memory}
        backText="Go to Memory"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="memory" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading memory" />;
  return <EditForm memory={memory} />;
}
