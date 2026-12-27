import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { freshData } from '../../../api/fresh-data';
import { saveFailure, useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { LoadingState } from '../../../components/LoadingState';
import { useNotifications } from '../../../shell/notifications';
import { validateRecordText } from './memory-contents-form';
import { memoryContentsKeys, useMemoryRecord, useUpdateRecord } from './memory-contents-queries';
import type { MemoryRecord } from './memory-contents-types';

const TITLE = 'Edit memory record';

interface EditRecordModalProps {
  memoryId: string;
  recordId: string;
  onDismiss: () => void;
}

function EditRecordForm({
  memoryId,
  record,
  onDismiss,
}: Omit<EditRecordModalProps, 'recordId'> & { record: MemoryRecord }) {
  const { notify } = useNotifications();
  const updateRecord = useUpdateRecord(memoryId, record.id);
  const {
    state: opened,
    hasChanged,
    reloadAfter,
  } = useLoadedState(memoryContentsKeys.record(memoryId, record.id), record);
  const [text, setText] = useState(record.text);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const textError = text === opened.text ? undefined : validateRecordText(text);

  function save(): void {
    setHasSubmitted(true);
    if (textError) return;
    if (text === opened.text) {
      onDismiss();
      return;
    }
    updateRecord.mutate(
      { text, loaded: { text: opened.text } },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Memory record ${record.id} was updated.` });
          onDismiss();
        },
        onError: (error) => void reloadAfter(error),
      },
    );
  }

  return (
    <FormModal
      header={TITLE}
      saving={updateRecord.isPending}
      error={saveFailure(updateRecord.error, 'Failed to update memory record')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Content" errorText={hasSubmitted ? textError : undefined}>
          <Textarea value={text} rows={8} onChange={({ detail }) => setText(detail.value)} />
        </FormField>
        {hasChanged && (
          <ChangedElsewhereAlert setting="The memory record">
            Another save replaces the current content: {opened.text}
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </FormModal>
  );
}

/** Built without a capture. Mount it only while it is open. */
export function EditRecordModal({ memoryId, recordId, onDismiss }: EditRecordModalProps) {
  const query = useMemoryRecord(memoryId, recordId);
  const record = freshData(query);
  if (record) return <EditRecordForm memoryId={memoryId} record={record} onDismiss={onDismiss} />;
  return (
    <FormModal
      header={TITLE}
      saving={false}
      saveDisabled
      error={dialogFailure(query.error, 'Failed to load memory record')}
      onSave={onDismiss}
      onDismiss={onDismiss}
    >
      {!query.error && <LoadingState text="Loading memory record" />}
    </FormModal>
  );
}
