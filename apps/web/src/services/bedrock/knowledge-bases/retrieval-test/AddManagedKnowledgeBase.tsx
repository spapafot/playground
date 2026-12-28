import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Pagination from '@cloudscape-design/components/pagination';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { FormModal } from '../../../../components/FormModal';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE } from '../../../../components/TablePreferences';
import { matchCountText } from '../../../../utils/match-count';
import { knowledgeBaseColumns } from '../knowledge-base-columns';
import { useKnowledgeBases } from '../knowledge-bases-queries';
import type { KnowledgeBaseSummary } from '../knowledge-bases-types';
import {
  type AddedKnowledgeBase,
  DEFAULT_SEARCH,
  MAX_KNOWLEDGE_BASES,
} from './test-configurations';

const COLUMN_DEFINITIONS = knowledgeBaseColumns(({ name }) => name);

interface AddManagedKnowledgeBaseProps {
  /** The Knowledge Bases that are searched already. */
  usedIds: readonly string[];
  /** Only agentic retrieval searches several Knowledge Bases. */
  isAvailable: boolean;
  onAdd: (knowledgeBases: AddedKnowledgeBase[]) => void;
}

function AddManagedKnowledgeBaseModal({
  usedIds,
  onAdd,
  onDismiss,
}: Omit<AddManagedKnowledgeBaseProps, 'isAvailable'> & { onDismiss: () => void }) {
  const { data: knowledgeBases = [], isPending, error, refetch } = useKnowledgeBases();
  const [newIds, setNewIds] = useState<readonly string[]>([]);
  const managed = knowledgeBases.filter(
    ({ type, status }) => type === 'MANAGED' && status === 'ACTIVE',
  );
  const isFull = usedIds.length + newIds.length >= MAX_KNOWLEDGE_BASES;
  const isUsed = ({ id }: KnowledgeBaseSummary) => usedIds.includes(id);
  const isNew = ({ id }: KnowledgeBaseSummary) => newIds.includes(id);
  const selected = managed.filter((item) => isUsed(item) || isNew(item));

  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } =
    useCollection(managed, {
      filtering: {
        fields: ['name', 'id'],
        empty: <EmptyState title="No Knowledge Base" description="No Knowledge Base to display" />,
        noMatch: (
          <EmptyState
            title="No matches"
            description="No Knowledge Base matches the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: {},
      pagination: { pageSize: DEFAULT_PAGE_SIZE },
    });

  return (
    <FormModal
      size="max"
      header={`Add Managed KB (${selected.length}/${managed.length})`}
      saveLabel="Add Managed KB"
      saving={false}
      saveDisabled={newIds.length === 0}
      onDismiss={onDismiss}
      onSave={() =>
        onAdd(managed.filter(isNew).map(({ id, name }) => ({ id, name, ...DEFAULT_SEARCH })))
      }
    >
      {error ? (
        <ResourceErrorAlert
          error={error}
          resourceLabel="Knowledge Bases"
          onRetry={() => void refetch()}
        />
      ) : (
        <FormField
          stretch
          description="Select a maximum of 5 managed Knowledge Bases from the provided list. The system uses agentic retrieval to enhance response accuracy and relevance."
        >
          <Table
            {...collectionProps}
            variant="borderless"
            items={items}
            columnDefinitions={COLUMN_DEFINITIONS}
            selectionType="multi"
            trackBy="id"
            selectedItems={selected}
            isItemDisabled={(item) => isUsed(item) || (isFull && !isNew(item))}
            onSelectionChange={({ detail }) =>
              setNewIds(
                detail.selectedItems
                  .filter((item) => !isUsed(item))
                  .map(({ id }) => id)
                  // "Select all" can take more than fit
                  .slice(0, MAX_KNOWLEDGE_BASES - usedIds.length),
              )
            }
            loading={isPending}
            loadingText="Loading Knowledge Bases"
            ariaLabels={{
              selectionGroupLabel: 'Knowledge Base selection',
              allItemsSelectionLabel: () => 'Select all Knowledge Bases',
              itemSelectionLabel: (_selection, { name }) => `Select ${name}`,
              tableLabel: 'Managed Knowledge Bases',
            }}
            filter={
              <TextFilter
                {...filterProps}
                filteringPlaceholder="Find KB"
                filteringAriaLabel="Find KB"
                countText={matchCountText(filteredItemsCount)}
              />
            }
            pagination={<Pagination {...paginationProps} />}
          />
        </FormField>
      )}
    </FormModal>
  );
}

export function AddManagedKnowledgeBase({
  usedIds,
  isAvailable,
  onAdd,
}: AddManagedKnowledgeBaseProps) {
  const [isOpen, setIsOpen] = useState(false);
  const remainingCount = MAX_KNOWLEDGE_BASES - usedIds.length;
  return (
    <div>
      <FormField
        constraintText={
          isAvailable
            ? `You can add up to ${remainingCount} more Managed KB.`
            : 'Select Agentic retrieval only API to test multiple Knowledge Bases together.'
        }
      >
        <Button disabled={!isAvailable || remainingCount === 0} onClick={() => setIsOpen(true)}>
          Add Managed KB
        </Button>
      </FormField>
      {isOpen && (
        <AddManagedKnowledgeBaseModal
          usedIds={usedIds}
          onDismiss={() => setIsOpen(false)}
          onAdd={(knowledgeBases) => {
            onAdd(knowledgeBases);
            setIsOpen(false);
          }}
        />
      )}
    </div>
  );
}
