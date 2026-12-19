import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import { formatKeyLong, formatProjection } from '../../dynamodb-format';
import type { KeyAttribute } from '../../dynamodb-types';
import {
  createIndexDraft,
  hasIndexDraftErrors,
  parseAttributeNames,
  validateIndexDraft,
  type IndexDraft,
  type IndexDraftErrors,
  type IndexKind,
} from '../../indexes/index-form';
import { IndexFormFields } from '../../indexes/IndexFormFields';
import { indexContextFor, type CreateTableValues } from './create-table-model';

const KIND_LABELS: Record<IndexKind, string> = { GSI: 'Global', LSI: 'Local' };

function draftKey(name: string, type: KeyAttribute['type']): KeyAttribute | null {
  return name.trim() ? { name: name.trim(), type } : null;
}

interface IndexModalProps {
  kind: IndexKind;
  values: CreateTableValues;
  onDismiss: () => void;
  onAdd: (draft: IndexDraft) => void;
}

function IndexModal({ kind, values, onDismiss, onAdd }: IndexModalProps) {
  const [draft, setDraft] = useState(() => createIndexDraft(kind));
  const [errors, setErrors] = useState<IndexDraftErrors>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const context = indexContextFor(values);
  const title = kind === 'GSI' ? 'Create global index' : 'Create local index';

  function change(changes: Partial<IndexDraft>): void {
    const next = { ...draft, ...changes };
    setDraft(next);
    if (hasSubmitted) {
      setErrors(validateIndexDraft(next, context));
    }
  }

  function add(): void {
    setHasSubmitted(true);
    const nextErrors = validateIndexDraft(draft, context);
    setErrors(nextErrors);
    if (!hasIndexDraftErrors(nextErrors)) {
      onAdd({ ...draft, name: draft.name.trim() });
    }
  }

  return (
    <Modal
      visible
      header={title}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" formAction="none" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" formAction="none" onClick={add}>
              Create index
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <IndexFormFields
        draft={draft}
        errors={errors}
        tablePartitionKey={draftKey(values.partitionKeyName, values.partitionKeyType)}
        onChange={change}
      />
    </Modal>
  );
}

interface SecondaryIndexesSectionProps {
  values: CreateTableValues;
  errorText?: string;
  onChange: (indexes: IndexDraft[]) => void;
  /** Imports create global indexes only. */
  allowsLocalIndexes?: boolean;
}

/** "Secondary indexes" on Create table: indexes drafted here are created with the table. */
export function SecondaryIndexesSection({
  values,
  errorText,
  onChange,
  allowsLocalIndexes = true,
}: SecondaryIndexesSectionProps) {
  const [openKind, setOpenKind] = useState<IndexKind | null>(null);
  const [selected, setSelected] = useState<IndexDraft[]>([]);
  const tablePartitionKey = draftKey(values.partitionKeyName, values.partitionKeyType);
  const hasSortKey = values.sortKeyName.trim() !== '';

  function deleteSelected(): void {
    onChange(values.indexes.filter((index) => !selected.includes(index)));
    setSelected([]);
  }

  return (
    <>
      <Table
        variant="container"
        items={values.indexes}
        trackBy="name"
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        ariaLabels={{
          selectionGroupLabel: 'Secondary indexes',
          itemSelectionLabel: (_, index) => index.name,
          allItemsSelectionLabel: () => 'Select all indexes',
        }}
        header={
          <Header
            variant="h2"
            counter={`(${values.indexes.length})`}
            info={<InfoLink topic="Secondary indexes" />}
            description={
              allowsLocalIndexes
                ? 'Secondary indexes let you query the table by other attributes. Local indexes can only be created with the table.'
                : 'Global secondary indexes let you query the table by other attributes.'
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button formAction="none" disabled={selected.length === 0} onClick={deleteSelected}>
                  Delete
                </Button>
                {allowsLocalIndexes && (
                  <Button
                    formAction="none"
                    disabled={!hasSortKey}
                    onClick={() => setOpenKind('LSI')}
                  >
                    Create local index
                  </Button>
                )}
                <Button formAction="none" onClick={() => setOpenKind('GSI')}>
                  Create global index
                </Button>
              </SpaceBetween>
            }
          >
            Secondary indexes
          </Header>
        }
        footer={
          errorText ? (
            <Box color="text-status-error" variant="small">
              {errorText}
            </Box>
          ) : undefined
        }
        columnDefinitions={[
          { id: 'name', header: 'Name', cell: (index) => index.name, isRowHeader: true },
          { id: 'type', header: 'Type', cell: (index) => KIND_LABELS[index.kind] },
          {
            id: 'partitionKey',
            header: 'Partition key',
            cell: (index) =>
              formatKeyLong(
                index.kind === 'GSI'
                  ? draftKey(index.partitionKeyName, index.partitionKeyType)
                  : tablePartitionKey,
              ),
          },
          {
            id: 'sortKey',
            header: 'Sort key',
            cell: (index) => formatKeyLong(draftKey(index.sortKeyName, index.sortKeyType)),
          },
          {
            id: 'projection',
            header: 'Projected attributes',
            cell: (index) =>
              formatProjection(index.projectionType, parseAttributeNames(index.nonKeyAttributes)),
          },
        ]}
        empty={
          <Box textAlign="center" color="inherit">
            <b>No secondary indexes</b>
            <Box variant="p" color="inherit">
              The table has no secondary indexes.
            </Box>
          </Box>
        }
      />
      {openKind && (
        <IndexModal
          kind={openKind}
          values={values}
          onDismiss={() => setOpenKind(null)}
          onAdd={(draft) => {
            onChange([...values.indexes, draft]);
            setOpenKind(null);
          }}
        />
      )}
    </>
  );
}
