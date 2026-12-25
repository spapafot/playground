import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { useEditForm } from '../../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { useReportUpdateFailure } from '../../components/update-failure';
import { ResourceNotFound } from '../components/ResourceNotFound';
import { identityMemoryPaths } from '../identity-memory-paths';
import { identityMemoryKeys, useMemory, useUpdateMemory } from '../identity-memory-queries';
import type { Memory } from '../identity-memory-types';
import {
  describeMemory,
  hasMemoryFormErrors,
  reapplyMemoryEdits,
  toUpdateMemoryInput,
  validateMemoryForm,
  valuesFromMemory,
} from './memory-form';
import { MemoryFields } from './MemoryFields';

/** UpdateMemory keeps what it is not sent, so a save sends only what the user changed. */
function EditForm({ memory }: { memory: Memory }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateMemory = useUpdateMemory(memory.id);
  const {
    state: opened,
    values,
    change,
    hasChanged,
    replaced,
    reloadAfter,
  } = useEditForm(identityMemoryKeys.memory(memory.id), memory, valuesFromMemory, {
    reapply: reapplyMemoryEdits,
    describe: describeMemory,
  });
  const reportFailure = useReportUpdateFailure(`memory ${memory.name}`);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateMemoryForm(values, opened);
  const detailsPath = identityMemoryPaths.memoryDetails(memory.id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasMemoryFormErrors(errors)) return;
    const input = toUpdateMemoryInput(values, opened);
    if (Object.keys(input).length === 0) {
      navigate(detailsPath);
      return;
    }
    updateMemory.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `Memory ${memory.name} is being updated.` });
        navigate(detailsPath);
      },
      onError: (error) => reportFailure(error, reloadAfter(error)),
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
        <SpaceBetween size="l">
          <MemoryFields
            values={values}
            errors={hasSubmitted ? errors : null}
            onChange={change}
            storedMemory={opened}
          />
          {hasChanged && <ChangedFieldsAlert setting="The memory" replaced={replaced} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture: description, expiry and the strategies, in one UpdateMemory. */
export function EditMemoryPage() {
  const { memoryId = '' } = useParams();
  const query = useMemory(memoryId);
  const { error, refetch } = query;
  const memory = freshData(query);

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
  if (!memory) return <LoadingState text="Loading memory" />;
  return <EditForm memory={memory} />;
}
