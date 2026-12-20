import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { ApiError } from '../../../../api/client';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useSaveQuery } from './saved-queries-queries';
import {
  joinSavedQueryName,
  splitSavedQueryName,
  validateSavedQueryName,
} from './saved-query-name';

const HTTP_CONFLICT = 409;

export interface SavedQueryRef {
  id: string;
  name: string;
}

interface SaveQueryModalProps {
  queryText: string;
  logGroupNames: string[];
  /** The saved query the tab came from; "Save query" replaces it. */
  savedQuery: SavedQueryRef | null;
  onSaved: (savedQuery: SavedQueryRef) => void;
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
  const reportError = useReportError();

  function save(asNew: boolean): void {
    const error = validateSavedQueryName(folder, name);
    setNameError(error);
    if (error) return;
    const fullName = joinSavedQueryName(folder, name);
    saveQuery.mutate(
      {
        id: asNew ? null : (savedQuery?.id ?? null),
        input: { name: fullName, queryString: queryText, logGroupNames },
      },
      {
        onSuccess: (id) => {
          notify({ type: 'success', content: `Query ${fullName} was saved.` });
          onSaved({ id, name: fullName });
          onDismiss();
        },
        onError: (saveError) => {
          if (saveError instanceof ApiError && saveError.status === HTTP_CONFLICT) {
            setNameError(saveError.message);
            return;
          }
          reportError(saveError, 'Failed to save query');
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
          </SpaceBetween>
        </Form>
      </form>
    </Modal>
  );
}
