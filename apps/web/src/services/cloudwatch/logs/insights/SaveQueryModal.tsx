import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../../components/dialog-failure';
import { DialogError } from '../../../../components/DialogError';
import { useNotifications } from '../../../../shell/notifications';
import { isSameValue } from '../../../../utils/changed-fields';
import type { OpenedSavedQuery } from './saved-queries-api';
import { useSaveQuery } from './saved-queries-queries';
import {
  joinSavedQueryName,
  splitSavedQueryName,
  validateSavedQueryName,
} from './saved-query-name';

const HTTP_CONFLICT = 409;

interface SaveQueryModalProps {
  queryText: string;
  logGroupNames: string[];
  /** The saved query the tab came from; "Save query" saves the changes to it. */
  savedQuery: OpenedSavedQuery | null;
  onSaved: (savedQuery: OpenedSavedQuery) => void;
  onDismiss: () => void;
}

function describeLogGroups(logGroupNames: readonly string[]): string {
  if (logGroupNames.length === 0) return 'None. The query runs on the log groups chosen then.';
  return logGroupNames.join(', ');
}

/** "Save query" (built without a capture): the query, its folder and its log group filter. */
export function SaveQueryModal({
  queryText,
  logGroupNames,
  savedQuery,
  onSaved,
  onDismiss,
}: SaveQueryModalProps) {
  const initial = splitSavedQueryName(savedQuery?.name ?? '');
  const [name, setName] = useState(initial.name);
  const [folder, setFolder] = useState(initial.folder);
  const [nameError, setNameError] = useState<string | null>(null);
  const saveQuery = useSaveQuery();
  const { notify } = useNotifications();
  const failure =
    saveQuery.error?.status === HTTP_CONFLICT
      ? undefined
      : dialogFailure(saveQuery.error, 'Failed to save query');

  function save(asNew: boolean): void {
    const error = validateSavedQueryName(folder, name);
    setNameError(error);
    if (error) return;
    const input = {
      name: joinSavedQueryName(folder, name),
      queryString: queryText,
      logGroupNames,
    };
    const opened = asNew ? null : savedQuery;
    if (opened && isSameValue({ id: opened.id, ...input }, opened)) {
      onDismiss();
      return;
    }
    saveQuery.mutate(
      { input, opened },
      {
        onSuccess: (id) => {
          notify({ type: 'success', content: `Query ${input.name} was saved.` });
          onSaved({ id, ...input });
          onDismiss();
        },
        onError: (saveError) => {
          if (saveError.status === HTTP_CONFLICT) setNameError(saveError.message);
        },
      },
    );
  }

  return (
    <Modal
      visible
      header="Save query"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            {savedQuery && (
              <Button disabled={saveQuery.isPending} onClick={() => save(true)}>
                Save as new query
              </Button>
            )}
            <Button variant="primary" loading={saveQuery.isPending} onClick={() => save(false)}>
              Save query
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save(false);
        }}
      >
        <Form>
          <SpaceBetween size="m">
            <FormField label="Query name" errorText={nameError}>
              <Input value={name} onChange={({ detail }) => setName(detail.value)} />
            </FormField>
            <FormField
              label={
                <>
                  Folder - <i>optional</i>
                </>
              }
              constraintText='Separate nested folders with "/", for example team/errors.'
            >
              <Input value={folder} onChange={({ detail }) => setFolder(detail.value)} />
            </FormField>
            <FormField
              label="Log groups"
              description="The log group filter is saved with the query."
            >
              <Box variant="span">{describeLogGroups(logGroupNames)}</Box>
            </FormField>
            {failure && <DialogError error={failure} />}
          </SpaceBetween>
        </Form>
      </form>
    </Modal>
  );
}
