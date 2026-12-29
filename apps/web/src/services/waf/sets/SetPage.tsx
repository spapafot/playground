import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { DeleteDialog } from '../components/DeleteDialog';
import { REGION_LABELS, SCOPE_LABELS } from '../waf-labels';
import { wafKeyFromParams } from '../waf-paths';
import { useDeleteWafResource, useWafSave } from '../waf-queries';
import { ADDRESS_VERSION_LABELS } from './addresses';
import { contentOf } from './set-draft';
import type { SetKind, StoredSet } from './set-kinds';
import { SetState } from './SetState';
import { useSet } from './set-queries';

interface SetProps {
  kind: SetKind;
  set: StoredSet;
}

function SettingsContainer({ kind, set }: SetProps) {
  const { texts } = kind;
  const { addressVersion } = set;
  return (
    <Container header={<Header variant="h2">{texts.settingsTitle}</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          {
            type: 'group',
            items: [
              { label: 'Name', value: set.name },
              { label: 'Description', value: set.description ?? EMPTY_VALUE },
              ...(addressVersion
                ? [{ label: 'IP version', value: ADDRESS_VERSION_LABELS[addressVersion] }]
                : []),
            ],
          },
          {
            type: 'group',
            items: [
              { label: texts.entriesCount, value: set.entries.length },
              { label: 'Scope', value: SCOPE_LABELS[set.scope] },
              { label: 'Region', value: REGION_LABELS[set.scope] },
            ],
          },
          {
            type: 'group',
            items: [
              { label: 'ID', value: <CopyableValue label="ID" value={set.id} /> },
              { label: 'ARN', value: <CopyableValue label="ARN" value={set.arn} /> },
              {
                label: 'Lock token',
                value: <CopyableValue label="Lock token" value={set.lockToken} />,
              },
            ],
          },
        ]}
      />
    </Container>
  );
}

function AddEntryDialog({ kind, set, onDismiss }: SetProps & { onDismiss: () => void }) {
  const { texts } = kind;
  const { notify } = useNotifications();
  const [text, setText] = useState('');
  const [showError, setShowError] = useState(false);
  const save = useWafSave((entry: string) => {
    const content = contentOf(set);
    return kind.update(set, { ...content, entries: [...content.entries, entry] }, content);
  });
  const entry = kind.normalizeEntry(text);
  const error = set.entries.includes(entry)
    ? 'The set has this entry already.'
    : kind.findEntryError(entry, set.addressVersion);

  function submit(): void {
    setShowError(true);
    if (error) return;
    save.mutate(entry, {
      onSuccess: () => {
        notify({ type: 'success', content: `${entry} was added to ${set.name}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header={texts.addDialog}
      saveLabel="Add"
      saveDisabled={entry === ''}
      saving={save.isPending}
      error={dialogFailure(save.error, `Failed to add ${entry}`)}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <FormField
        label={texts.addDialogLabel}
        description={texts.addDialogDescription}
        constraintText={texts.addDialogConstraint}
        errorText={showError ? error : undefined}
      >
        <Input
          value={text}
          placeholder={`Enter ${texts.addDialogLabel}`}
          onChange={({ detail }) => setText(detail.value)}
        />
      </FormField>
    </FormModal>
  );
}

interface DeleteEntryDialogProps extends SetProps {
  entry: string;
  onDismiss: () => void;
}

function DeleteEntryDialog({ kind, set, entry, onDismiss }: DeleteEntryDialogProps) {
  const { notify } = useNotifications();
  const save = useWafSave(() => {
    const content = contentOf(set);
    const entries = content.entries.filter((other) => other !== entry);
    return kind.update(set, { ...content, entries }, content);
  });
  return (
    <ConfirmModal
      title={`Delete ${kind.texts.entry}`}
      confirmLabel="Delete"
      loading={save.isPending}
      error={dialogFailure(save.error, `Failed to delete ${entry}`)}
      onConfirm={() =>
        save.mutate(undefined, {
          onSuccess: () => {
            notify({ type: 'success', content: `${entry} was deleted from ${set.name}.` });
            onDismiss();
          },
        })
      }
      onDismiss={onDismiss}
    >
      Are you sure you want to delete <b>{entry}</b> from {set.name}?
    </ConfirmModal>
  );
}

interface Entry {
  value: string;
}

function EntriesTable({ kind, set }: SetProps) {
  const { texts } = kind;
  const query = useSet(kind, set);
  const [isAdding, setIsAdding] = useState(false);
  const [deletedEntry, setDeletedEntry] = useState<string | null>(null);
  const canAdd = set.entries.length < kind.maxEntries;
  return (
    <>
      <ResourceTable<Entry>
        title={texts.entries}
        query={{ ...query, data: set.entries.map((value) => ({ value })) }}
        variant="container"
        hidesRefresh
        isSelectable
        columnDefinitions={[
          {
            id: 'entry',
            header: texts.entryHeader,
            cell: ({ value }) => <CopyableValue label={texts.entryHeader} value={value} />,
            sortingField: 'value',
            isRowHeader: true,
          },
        ]}
        getKey={({ value }) => value}
        getName={({ value }) => value}
        getSearchTexts={({ value }) => [value]}
        emptyTitle={texts.emptyTable}
        emptyDescription={`This ${kind.label} is empty. A rule that uses it matches no request.`}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => setDeletedEntry(selected?.value ?? null)}>
              Delete
            </Button>
            <Button
              variant="primary"
              disabled={!canAdd}
              disabledReason={`A ${kind.label} can have up to ${kind.maxEntries} entries.`}
              onClick={() => setIsAdding(true)}
            >
              {texts.addEntryInTable}
            </Button>
          </SpaceBetween>
        )}
      />
      {isAdding && <AddEntryDialog kind={kind} set={set} onDismiss={() => setIsAdding(false)} />}
      {deletedEntry !== null && (
        <DeleteEntryDialog
          kind={kind}
          set={set}
          entry={deletedEntry}
          onDismiss={() => setDeletedEntry(null)}
        />
      )}
    </>
  );
}

function SetContents({ kind, set }: SetProps) {
  const navigate = useNavigate();
  const deletion = useDeleteWafResource(kind.collection);
  const [isDeleting, setIsDeleting] = useState(false);
  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={() => setIsDeleting(true)}>Delete set</Button>
            <Button onClick={() => navigate(kind.paths.edit(set))}>{kind.texts.edit}</Button>
          </SpaceBetween>
        }
      >
        {set.name}
      </Header>
      <SettingsContainer kind={kind} set={set} />
      <EntriesTable kind={kind} set={set} />
      {isDeleting && (
        <DeleteDialog
          resourceType={kind.label}
          name={set.name}
          deletion={deletion}
          variables={set}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(kind.paths.list)}
        />
      )}
    </SpaceBetween>
  );
}

/** One IP set or regex pattern set. */
export function SetPage({ kind }: { kind: SetKind }) {
  const setKey = wafKeyFromParams(useParams());
  return (
    <SetState kind={kind} setKey={setKey}>
      {(set) => <SetContents kind={kind} set={set} />}
    </SetState>
  );
}
