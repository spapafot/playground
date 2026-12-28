import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { type KeyboardEvent, useState } from 'react';

import { EmptyState } from '../../../../../components/EmptyState';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../../config';
import { matchCountText } from '../../../../../utils/match-count';
import { selectedRows } from '../../../selected-rows';
import { AddPhrasesModal } from './AddPhrasesModal';
import { MAX_PHRASES, type PhraseDraft } from './vocabulary-form';

interface PhraseRow extends PhraseDraft {
  /** A phrase has no ID, and a list can hold one twice. */
  position: number;
}

interface PhrasesTableProps {
  phrases: PhraseDraft[];
  onChange: (phrases: PhraseDraft[]) => void;
}

/** "Phrases" of a list. A change waits in the form until "Save updates". */
export function PhrasesTable({ phrases, onChange }: PhrasesTableProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const rows: PhraseRow[] = phrases.map((phrase, position) => ({ ...phrase, position }));
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(rows, {
      filtering: {
        fields: ['text', 'displayAsText'],
        empty: <EmptyState title="No phrases" description="A list needs at least one phrase." />,
        noMatch: (
          <EmptyState
            title="No matches"
            description="No phrases match the filter."
            action={
              <Button formAction="none" onClick={() => actions.setFiltering('')}>
                Clear filter
              </Button>
            }
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'text' } } },
      selection: { trackBy: rowKey },
    });
  const selected = selectedRows(rows, collectionProps.selectedItems, rowKey);

  function removeSelected(): void {
    const positions = new Set(selected.map(({ position }) => position));
    onChange(phrases.filter((_phrase, position) => !positions.has(position)));
    // The rows below move up, and would take over the selection
    actions.setSelectedItems([]);
  }

  return (
    <>
      <div onKeyDown={keepEnterFromSaving}>
        <Table
          {...collectionProps}
          items={items}
          variant="container"
          selectionType="multi"
          wrapLines
          ariaLabels={{
            selectionGroupLabel: 'Phrase selection',
            allItemsSelectionLabel: () => 'Select all phrases',
            itemSelectionLabel: (_selection, { text }) => `Select ${text}`,
            tableLabel: 'Phrases',
          }}
          header={
            <Header
              counter={`(${phrases.length})`}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button formAction="none" disabled={!selected.length} onClick={removeSelected}>
                    Delete phrases
                  </Button>
                  <Button
                    formAction="none"
                    iconName="add-plus"
                    disabled={phrases.length >= MAX_PHRASES}
                    disabledReason={`A list can have up to ${MAX_PHRASES} phrases.`}
                    onClick={() => setIsAdding(true)}
                  >
                    Add phrases
                  </Button>
                </SpaceBetween>
              }
            >
              Phrases
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find phrases"
              filteringAriaLabel="Find phrases"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          pagination={<Pagination {...paginationProps} />}
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel="phrases"
              onPageSizeChange={setPageSize}
            />
          }
          columnDefinitions={[
            {
              id: 'text',
              header: 'Phrase',
              cell: ({ text }) => text,
              sortingField: 'text',
              isRowHeader: true,
            },
            {
              id: 'displayAsText',
              header: (
                <>
                  Display as - <i>optional</i>
                </>
              ),
              ariaLabel: ({ sorted, descending, disabled }) =>
                ['Display as', !disabled && sorted && (descending ? 'descending' : 'ascending')]
                  .filter(Boolean)
                  .join(', '),
              cell: ({ displayAsText }) => displayAsText || EMPTY_VALUE,
              sortingField: 'displayAsText',
            },
          ]}
        />
      </div>
      {isAdding && (
        <AddPhrasesModal
          maxPhrases={MAX_PHRASES - phrases.length}
          onAdd={(added) => {
            onChange([...phrases, ...added]);
            setIsAdding(false);
          }}
          onDismiss={() => setIsAdding(false)}
        />
      )}
    </>
  );
}

/** Enter in the search box or on a checkbox would save the form around the table. */
function keepEnterFromSaving(event: KeyboardEvent): void {
  if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault();
}

function rowKey({ position }: PhraseRow): string {
  return String(position);
}
