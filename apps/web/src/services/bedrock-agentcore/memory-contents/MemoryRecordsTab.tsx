import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { formatList } from '../components/value-lists';
import type { Memory } from '../identity-memory/identity-memory-types';
import { CreateRecordModal } from './CreateRecordModal';
import { EditRecordModal } from './EditRecordModal';
import { validateNamespace } from './memory-contents-form';
import { strategyName } from './memory-contents-format';
import { useDeleteRecord, useMemoryRecords } from './memory-contents-queries';
import type { MemoryRecord, RecordSearch } from './memory-contents-types';
import './memory-contents.css';

const ALL_RECORDS: RecordSearch = { namespacePath: '/', query: '' };
const SCORE_DECIMALS = 2;

function SearchForm({ onSearch }: { onSearch: (search: RecordSearch) => void }) {
  const [namespacePath, setNamespacePath] = useState(ALL_RECORDS.namespacePath);
  const [query, setQuery] = useState(ALL_RECORDS.query);
  const [namespaceError, setNamespaceError] = useState<string>();

  function submit(event: FormEvent): void {
    event.preventDefault();
    const error = validateNamespace(namespacePath);
    setNamespaceError(error);
    if (!error) onSearch({ namespacePath: namespacePath.trim(), query: query.trim() });
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Search memory records">
      <Form actions={<Button formAction="submit">Search</Button>}>
        <ColumnLayout columns={2}>
          <FormField
            label="Namespace path"
            description="Shows the records in this namespace and in the ones below it."
            errorText={namespaceError}
          >
            <Input
              value={namespacePath}
              onChange={({ detail }) => setNamespacePath(detail.value)}
            />
          </FormField>
          <FormField
            label={
              <>
                Search query - <i>optional</i>
              </>
            }
            description="Shows the best matches first. The emulator scores a record by the share of the query that it contains, not by its meaning."
          >
            <Input value={query} onChange={({ detail }) => setQuery(detail.value)} />
          </FormField>
        </ColumnLayout>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function MemoryRecordsTab({ memory }: { memory: Memory }) {
  const [search, setSearch] = useState(ALL_RECORDS);
  const [isCreating, setIsCreating] = useState(false);
  const [editedId, setEditedId] = useState<string | null>(null);
  const [deletedId, setDeletedId] = useState<string | null>(null);
  const records = useMemoryRecords(memory.id, search);
  const deleteRecord = useDeleteRecord(memory.id);
  const isRanked = search.query !== '';
  const createButton = <Button onClick={() => setIsCreating(true)}>Create memory record</Button>;

  return (
    <SpaceBetween size="l">
      <SearchForm onSearch={setSearch} />
      <ResourceTable
        // A search has its own order, which the table takes only when it opens
        key={isRanked ? 'ranked' : 'all'}
        title="Memory records"
        variant="container"
        description="Long-term memory. A strategy makes records from the events of a session within seconds. The emulator runs no language model, so they repeat what the user wrote."
        query={records}
        isSelectable
        getKey={({ id }) => id}
        getName={({ id }) => id}
        getSearchTexts={({ id, text, namespaces }) => [id, text, ...namespaces]}
        emptyTitle="No memory records"
        emptyDescription="There are no records in this namespace path."
        emptyAction={createButton}
        defaultSorting={{ columnId: isRanked ? 'score' : 'createdAt', isDescending: true }}
        columnDefinitions={[
          {
            id: 'text',
            header: 'Content',
            cell: ({ text }) => <div className="agentcore-memory-text">{text}</div>,
            isRowHeader: true,
            minWidth: 300,
          },
          {
            id: 'namespace',
            header: 'Namespace',
            cell: ({ namespaces }) => formatList(namespaces),
            width: 220,
          },
          {
            id: 'strategy',
            header: 'Strategy',
            cell: ({ strategyId }) => strategyName(strategyId, memory.strategies),
            width: 160,
          },
          ...(isRanked
            ? [
                {
                  id: 'score',
                  header: 'Score',
                  cell: ({ score }: MemoryRecord) => score?.toFixed(SCORE_DECIMALS) ?? EMPTY_VALUE,
                  sortingField: 'score',
                  width: 110,
                },
              ]
            : []),
          {
            id: 'createdAt',
            header: 'Created',
            cell: ({ createdAt }) => formatDateTime(createdAt),
            sortingField: 'createdAt',
            width: 220,
          },
        ]}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => selected && setDeletedId(selected.id)}>
              Delete
            </Button>
            <Button disabled={!selected} onClick={() => selected && setEditedId(selected.id)}>
              Edit
            </Button>
            {createButton}
          </SpaceBetween>
        )}
      />
      {isCreating && (
        <CreateRecordModal
          memoryId={memory.id}
          strategies={memory.strategies}
          onDismiss={() => setIsCreating(false)}
        />
      )}
      {editedId && (
        <EditRecordModal
          memoryId={memory.id}
          recordId={editedId}
          onDismiss={() => setEditedId(null)}
        />
      )}
      {deletedId && (
        <DeleteResourceModal
          resourceType="memory record"
          name={deletedId}
          deletion={deleteRecord}
          variables={deletedId}
          onDismiss={() => setDeletedId(null)}
        />
      )}
    </SpaceBetween>
  );
}
