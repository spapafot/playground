import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Multiselect from '@cloudscape-design/components/multiselect';
import { useState } from 'react';

import { FormModal } from '../../../../components/FormModal';
import { useKnowledgeBases } from '../knowledge-bases-queries';
import {
  type AddedKnowledgeBase,
  DEFAULT_SEARCH,
  MAX_KNOWLEDGE_BASES,
} from './test-configurations';

interface AddManagedKnowledgeBaseProps {
  /** The Knowledge Bases that are searched already. */
  usedIds: readonly string[];
  /** Only one API searches several Knowledge Bases. */
  isAvailable: boolean;
  onAdd: (knowledgeBases: AddedKnowledgeBase[]) => void;
}

/** Built without a capture. */
function AddManagedKnowledgeBaseModal({
  usedIds,
  onAdd,
  onDismiss,
}: Omit<AddManagedKnowledgeBaseProps, 'isAvailable'> & { onDismiss: () => void }) {
  const { data: knowledgeBases = [], isPending, error, refetch } = useKnowledgeBases();
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  const available = knowledgeBases.filter(
    ({ id, type, status }) => type === 'MANAGED' && status === 'ACTIVE' && !usedIds.includes(id),
  );
  const options = available.map(({ id, name }) => ({ value: id, label: name, description: id }));
  const isTooMany = usedIds.length + selectedIds.length > MAX_KNOWLEDGE_BASES;

  return (
    <FormModal
      header="Add Managed KB"
      saveLabel="Add"
      saving={false}
      saveDisabled={selectedIds.length === 0 || isTooMany}
      onDismiss={onDismiss}
      onSave={() =>
        onAdd(
          available
            .filter(({ id }) => selectedIds.includes(id))
            .map(({ id, name }) => ({ id, name, ...DEFAULT_SEARCH })),
        )
      }
    >
      <FormField
        label="Managed Knowledge Bases"
        constraintText={`You can test up to ${MAX_KNOWLEDGE_BASES} Knowledge Bases together.`}
        errorText={isTooMany && `Select up to ${MAX_KNOWLEDGE_BASES - usedIds.length}.`}
      >
        <Multiselect
          selectedOptions={options.filter(({ value }) => selectedIds.includes(value))}
          options={options}
          placeholder="Select Knowledge Bases"
          filteringType="auto"
          statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
          loadingText="Loading Knowledge Bases"
          errorText="The Knowledge Bases could not be loaded."
          recoveryText="Retry"
          onLoadItems={() => {
            if (error) void refetch();
          }}
          empty="No other managed Knowledge Base"
          deselectAriaLabel={({ label }) => `Remove ${label}`}
          onChange={({ detail }) =>
            setSelectedIds(detail.selectedOptions.flatMap(({ value }) => value ?? []))
          }
        />
      </FormField>
    </FormModal>
  );
}

export function AddManagedKnowledgeBase({
  usedIds,
  isAvailable,
  onAdd,
}: AddManagedKnowledgeBaseProps) {
  const [isOpen, setIsOpen] = useState(false);
  const isFull = usedIds.length >= MAX_KNOWLEDGE_BASES;
  return (
    <>
      <FormField
        constraintText={
          isAvailable
            ? `Up to ${MAX_KNOWLEDGE_BASES} Knowledge Bases.`
            : 'Select Agentic retrieval only API to test multiple Knowledge Bases together.'
        }
      >
        <Button
          iconName="add-plus"
          disabled={!isAvailable || isFull}
          onClick={() => setIsOpen(true)}
        >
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
    </>
  );
}
