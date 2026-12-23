import type { PropertyFilterQuery } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type ReactNode } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { deleteFilterSet, saveFilterSet, useStoredFilterSets } from './filter-set-store';

const MAX_NAME_LENGTH = 100;
const NO_FILTER: PropertyFilterQuery = { tokens: [], operation: 'and' };
const STORAGE_ERROR = 'This browser does not let Playground store filter sets.';

type OpenDialog = 'save' | 'delete' | null;

interface FilterSetDialogProps {
  header: string;
  confirmLabel: string;
  onConfirm: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

function FilterSetDialog({
  header,
  confirmLabel,
  onConfirm,
  onDismiss,
  children,
}: FilterSetDialogProps) {
  return (
    <Modal
      visible
      header={header}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {children}
    </Modal>
  );
}

function SaveFilterSetDialog({
  takenNames,
  onSave,
  onDismiss,
}: {
  takenNames: readonly string[];
  onSave: (name: string) => void;
  onDismiss: () => void;
}) {
  const [name, setName] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const trimmedName = name.trim();
  let error: string | null = null;
  if (trimmedName === '') error = 'Enter a name.';
  else if (trimmedName.length > MAX_NAME_LENGTH) {
    error = `Use at most ${MAX_NAME_LENGTH} characters.`;
  } else if (takenNames.includes(trimmedName)) error = 'A filter set with this name exists.';

  return (
    <FilterSetDialog
      header="Save filter set"
      confirmLabel="Save"
      onDismiss={onDismiss}
      onConfirm={() => {
        setHasSubmitted(true);
        if (!error) onSave(trimmedName);
      }}
    >
      <FormField
        label="Filter set name"
        description="The filter set is kept in this browser."
        errorText={hasSubmitted ? error : undefined}
      >
        <Input value={name} onChange={({ detail }) => setName(detail.value)} />
      </FormField>
    </FilterSetDialog>
  );
}

interface SavedFilterSetsOptions {
  /** Where this list keeps its sets, for example "playground.ec2.instances.filterSets". */
  storageKey: string;
  query: PropertyFilterQuery;
  onQueryChange: (query: PropertyFilterQuery) => void;
}

/**
 * The console's "Saved filter sets" of a list: spread `slots` on its PropertyFilter and render
 * `dialog` next to the table.
 */
export function useSavedFilterSets({ storageKey, query, onQueryChange }: SavedFilterSetsOptions): {
  slots: { customControl: ReactNode; customFilterActions: ReactNode };
  dialog: ReactNode;
} {
  const { notify } = useNotifications();
  const filterSets = useStoredFilterSets(storageKey);
  const [currentName, setCurrentName] = useState<string | null>(null);
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  const hasFilter = query.tokens.length > 0 || (query.tokenGroups?.length ?? 0) > 0;
  // A cleared filter belongs to no set any more; a changed one can still update its set
  if (currentName !== null && !hasFilter) setCurrentName(null);
  const current = filterSets.find((filterSet) => filterSet.name === currentName);
  const options = filterSets.map(({ name }) => ({ value: name, label: name }));

  function report(isStored: boolean, success: string): void {
    notify(
      isStored
        ? { type: 'success', content: success }
        : { type: 'error', header: 'Failed to change the filter sets', content: STORAGE_ERROR },
    );
  }

  function choose(name: string | undefined): void {
    const chosen = filterSets.find((filterSet) => filterSet.name === name);
    if (!chosen) return;
    setCurrentName(chosen.name);
    onQueryChange(chosen.query);
  }

  function save(name: string, success: string): void {
    const isStored = saveFilterSet(storageKey, { name, query });
    report(isStored, success);
    if (isStored) setCurrentName(name);
  }

  let dialog: ReactNode = null;
  if (openDialog === 'save') {
    dialog = (
      <SaveFilterSetDialog
        takenNames={filterSets.map((filterSet) => filterSet.name)}
        onDismiss={() => setOpenDialog(null)}
        onSave={(name) => {
          save(name, `Successfully saved filter set ${name}`);
          setOpenDialog(null);
        }}
      />
    );
  } else if (openDialog === 'delete' && current) {
    dialog = (
      <FilterSetDialog
        header="Delete filter set"
        confirmLabel="Delete"
        onDismiss={() => setOpenDialog(null)}
        onConfirm={() => {
          report(
            deleteFilterSet(storageKey, current.name),
            `Successfully deleted filter set ${current.name}`,
          );
          setCurrentName(null);
          setOpenDialog(null);
        }}
      >
        Delete filter set <b>{current.name}</b>? The filter of the list stays as it is.
      </FilterSetDialog>
    );
  }

  return {
    slots: {
      customControl: (
        <Select
          inlineLabelText="Saved filter sets"
          placeholder="Choose filter set"
          empty="No filter sets"
          expandToViewport
          options={options}
          selectedOption={options.find((option) => option.value === current?.name) ?? null}
          onChange={({ detail }) => choose(detail.selectedOption.value)}
        />
      ),
      customFilterActions: (
        <ButtonDropdown
          ariaLabel="Filter set actions"
          expandToViewport
          mainAction={{ text: 'Clear filters', onClick: () => onQueryChange(NO_FILTER) }}
          items={[
            { id: 'save', text: 'Save as new filter set' },
            { id: 'update', text: 'Update current filter set', disabled: !current },
            { id: 'delete', text: 'Delete current filter set', disabled: !current },
          ]}
          onItemClick={({ detail }) => {
            if (detail.id === 'update' && current) {
              save(current.name, `Successfully updated filter set ${current.name}`);
            } else if (detail.id === 'save' || detail.id === 'delete') {
              setOpenDialog(detail.id);
            }
          }}
        />
      ),
    },
    dialog,
  };
}
