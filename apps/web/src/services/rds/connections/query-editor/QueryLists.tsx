import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import type { StatementStatus } from './ResultTabs';
import { SAMPLE_QUERIES, type SampleQuery, type SavedQuery } from './saved-queries';

const QUERY_NAME_MAX = 100;

/** A statement run in this browser tab, for the Recent tab. */
export interface HistoryEntry {
  id: string;
  start: string;
  database: string;
  statement: string;
  status: StatementStatus;
}

function SqlText({ sql }: { sql: string }) {
  return <Box variant="code">{sql}</Box>;
}

interface RecentQueriesProps {
  entries: readonly HistoryEntry[];
  onOpen: (sql: string) => void;
}

/** Recent (convention): the statements run in this session, newest first. */
export function RecentQueries({ entries, onOpen }: RecentQueriesProps) {
  const [selected, setSelected] = useState<HistoryEntry[]>([]);
  return (
    <Table
      variant="embedded"
      items={[...entries]}
      trackBy="id"
      selectionType="single"
      selectedItems={selected}
      onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
      ariaLabels={{
        tableLabel: 'Recent queries',
        itemSelectionLabel: (_selection, entry) => `Select ${entry.statement}`,
        selectionGroupLabel: 'Recent query selection',
      }}
      wrapLines
      header={
        <Header
          counter={`(${entries.length})`}
          actions={
            <Button
              disabled={selected.length === 0}
              onClick={() => selected[0] && onOpen(selected[0].statement)}
            >
              Open in editor
            </Button>
          }
        >
          Recent queries
        </Header>
      }
      columnDefinitions={[
        { id: 'start', header: 'Start', cell: (entry) => formatDateTime(entry.start) },
        { id: 'database', header: 'Database', cell: (entry) => entry.database },
        {
          id: 'statement',
          header: 'Statement',
          cell: (entry) => <SqlText sql={entry.statement} />,
        },
        {
          id: 'status',
          header: 'Status',
          cell: (entry) =>
            entry.status === 'failed' ? (
              <StatusIndicator type="error">Failed</StatusIndicator>
            ) : (
              <StatusIndicator type="success">Success</StatusIndicator>
            ),
        },
      ]}
      empty={
        <EmptyState
          title="No recent queries"
          description="The statements you run in this session appear here."
        />
      }
    />
  );
}

interface SavedQueriesProps {
  queries: readonly SavedQuery[];
  onOpen: (sql: string) => void;
  onDelete: (id: string) => void;
}

/** Saved queries (convention): kept in this browser's storage. */
export function SavedQueries({ queries, onOpen, onDelete }: SavedQueriesProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = queries.find((query) => query.id === selectedId) ?? null;
  return (
    <Table
      variant="embedded"
      items={[...queries]}
      trackBy="id"
      selectionType="single"
      selectedItems={selected ? [selected] : []}
      onSelectionChange={({ detail }) => setSelectedId(detail.selectedItems[0]?.id ?? null)}
      ariaLabels={{
        tableLabel: 'Saved queries',
        itemSelectionLabel: (_selection, query) => `Select ${query.name}`,
        selectionGroupLabel: 'Saved query selection',
      }}
      wrapLines
      header={
        <Header
          counter={`(${queries.length})`}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={!selected}
                onClick={() => {
                  if (!selected) return;
                  onDelete(selected.id);
                  setSelectedId(null);
                }}
              >
                Delete
              </Button>
              <Button disabled={!selected} onClick={() => selected && onOpen(selected.sql)}>
                Open in editor
              </Button>
            </SpaceBetween>
          }
        >
          Saved queries
        </Header>
      }
      columnDefinitions={[
        { id: 'name', header: 'Name', cell: (query) => query.name, isRowHeader: true },
        {
          id: 'description',
          header: 'Description',
          cell: (query) => query.description || EMPTY_VALUE,
        },
        { id: 'database', header: 'Database', cell: (query) => query.database ?? EMPTY_VALUE },
        { id: 'saved', header: 'Saved', cell: (query) => formatDateTime(query.savedAt) },
      ]}
      empty={
        <EmptyState
          title="No saved queries"
          description="Save a query from the editor to run it again later."
        />
      }
    />
  );
}

interface SampleQueriesProps {
  onOpen: (sql: string) => void;
}

/** Sample queries (convention): statements the emulator's Data API answers. */
export function SampleQueries({ onOpen }: SampleQueriesProps) {
  return (
    <Table<SampleQuery>
      variant="embedded"
      items={[...SAMPLE_QUERIES]}
      trackBy="name"
      wrapLines
      ariaLabels={{ tableLabel: 'Sample queries' }}
      header={<Header counter={`(${SAMPLE_QUERIES.length})`}>Sample queries</Header>}
      columnDefinitions={[
        { id: 'name', header: 'Name', cell: (query) => query.name, isRowHeader: true },
        { id: 'description', header: 'Description', cell: (query) => query.description },
        { id: 'sql', header: 'Query', cell: (query) => <SqlText sql={query.sql} /> },
        {
          id: 'open',
          header: 'Actions',
          cell: (query) => (
            <Button
              variant="inline-link"
              ariaLabel={`Open ${query.name} in editor`}
              onClick={() => onOpen(query.sql)}
            >
              Open in editor
            </Button>
          ),
        },
      ]}
    />
  );
}

interface SaveQueryModalProps {
  onDismiss: () => void;
  onSave: (name: string, description: string) => void;
}

/** "Save query" (convention). */
export function SaveQueryModal({ onDismiss, onSave }: SaveQueryModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameError = !name.trim()
    ? 'Enter a query name.'
    : name.length > QUERY_NAME_MAX
      ? 'Use up to 100 characters.'
      : null;

  function save(): void {
    setHasSubmitted(true);
    if (nameError) return;
    onSave(name.trim(), description.trim());
  }

  return (
    <Modal
      visible
      onDismiss={onDismiss}
      header="Save query"
      closeAriaLabel="Close"
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Query name"
          constraintText="Up to 100 characters."
          errorText={hasSubmitted ? nameError : null}
        >
          <Input value={name} onChange={({ detail }) => setName(detail.value)} />
        </FormField>
        <FormField
          label={
            <>
              Description - <i>optional</i>
            </>
          }
        >
          <Input value={description} onChange={({ detail }) => setDescription(detail.value)} />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
