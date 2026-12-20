import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import type { ReactNode } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';
import {
  entityColumns,
  entityKey,
  matchesEntity,
  type EntityRow,
  useEntityLockedReason,
} from './policy-entity-rows';

interface EntityPickerModalProps {
  header: string;
  description?: ReactNode;
  candidates: EntityRow[];
  isLoading: boolean;
  /** Shown when there is nothing to choose, for example "No entities to attach to." */
  emptyDescription: string;
  submitLabel: string;
  isSubmitting: boolean;
  onSubmit: (entities: EntityRow[]) => void;
  onDismiss: () => void;
}

/** A dialog that picks roles, users or groups for one policy action (built without a capture). */
export function EntityPickerModal({
  header,
  description,
  candidates,
  isLoading,
  emptyDescription,
  submitLabel,
  isSubmitting,
  onSubmit,
  onDismiss,
}: EntityPickerModalProps) {
  const lockedReasonOf = useEntityLockedReason();
  const { items, collectionProps, filterProps, paginationProps } = useCollection(candidates, {
    filtering: {
      filteringFunction: matchesEntity,
      empty: <EmptyState title="No resources" description={emptyDescription} />,
      noMatch: <EmptyState title="No matches" description="We can't find a match." />,
    },
    pagination: { pageSize: DEFAULT_PAGE_SIZE },
    sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
    selection: { trackBy: entityKey },
  });
  const selected = collectionProps.selectedItems ?? [];

  return (
    <Modal
      visible
      size="large"
      header={header}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={selected.length === 0}
              loading={isSubmitting}
              onClick={() => onSubmit([...selected])}
            >
              {submitLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        {description && <Box>{description}</Box>}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={entityColumns(lockedReasonOf)}
          isItemDisabled={(entity) => lockedReasonOf(entity) !== undefined}
          selectionType="multi"
          trackBy={entityKey}
          variant="embedded"
          loading={isLoading}
          loadingText="Loading entities"
          ariaLabels={{
            selectionGroupLabel: 'Entity selection',
            allItemsSelectionLabel: () => 'Select all entities',
            itemSelectionLabel: (_selection, entity) => `Select ${entity.name}`,
            tableLabel: header,
          }}
          header={<Header counter={`(${candidates.length})`}>IAM entities</Header>}
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Search"
              filteringAriaLabel="Search entities"
            />
          }
          pagination={<Pagination {...paginationProps} />}
        />
      </SpaceBetween>
    </Modal>
  );
}
