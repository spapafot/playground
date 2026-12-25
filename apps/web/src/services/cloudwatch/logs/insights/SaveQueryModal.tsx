import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { type ApiError, isChangedSinceOpened } from '../../../../api/client';
import { saveFailure } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { DialogError } from '../../../../components/DialogError';
import { useNotifications } from '../../../../shell/notifications';
import { isSameValue } from '../../../../utils/changed-fields';
import type { OpenedSavedQuery, SavedQuery } from './saved-queries-api';
import { savedQueryKeys, useSavedQueries, useSaveQuery } from './saved-queries-queries';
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
  /** After a refused save: the query as somebody else saved it, which the tab goes on from. */
  onChangedElsewhere: (stored: OpenedSavedQuery) => void;
  onDismiss: () => void;
}

/** A name that another query has. The API answers 409 for a query that changed elsewhere too. */
function isNameTaken(error: ApiError | null): boolean {
  return error?.status === HTTP_CONFLICT && !isChangedSinceOpened(error);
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
  onChangedElsewhere,
  onDismiss,
}: SaveQueryModalProps) {
  const initial = splitSavedQueryName(savedQuery?.name ?? '');
  const [name, setName] = useState(initial.name);
  const [folder, setFolder] = useState(initial.folder);
  const [nameError, setNameError] = useState<string | null>(null);
  const [hasChanged, setHasChanged] = useState(false);
  const queryClient = useQueryClient();
  // Read here, so that a refused save reads them again
  useSavedQueries();
  const saveQuery = useSaveQuery();
  const { notify } = useNotifications();
  const failure = isNameTaken(saveQuery.error)
    ? undefined
    : saveFailure(saveQuery.error, 'Failed to save query');

  /** Goes on from the stored query, so that a second save replaces its text on purpose. */
  function takeOverStoredQuery(opened: OpenedSavedQuery): void {
    const stored = queryClient
      .getQueryData<SavedQuery[]>(savedQueryKeys.all)
      ?.find(({ id }) => id === opened.id);
    setHasChanged(true);
    if (!stored) return;
    if (joinSavedQueryName(folder, name) === opened.name) {
      const renamed = splitSavedQueryName(stored.name);
      setName(renamed.name);
      setFolder(renamed.folder);
    }
    onChangedElsewhere({
      id: stored.id,
      name: stored.name,
      queryString: stored.queryString,
      logGroupNames: stored.logGroupNames,
    });
  }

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
          if (isNameTaken(saveError)) setNameError(saveError.message);
          else if (opened && isChangedSinceOpened(saveError)) takeOverStoredQuery(opened);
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
            {hasChanged && (
              <ChangedElsewhereAlert setting="The query">
                Saving again replaces the query text that is stored now. A name or log groups that
                you left alone are the stored ones. Save as new query keeps both queries.
              </ChangedElsewhereAlert>
            )}
            {failure && <DialogError error={failure} />}
          </SpaceBetween>
        </Form>
      </form>
    </Modal>
  );
}
