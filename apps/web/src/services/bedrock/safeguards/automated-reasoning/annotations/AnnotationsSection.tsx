import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Cards from '@cloudscape-design/components/cards';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../../../components/DeleteResourceModal';
import { EmptyState } from '../../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE } from '../../../../../components/TablePreferences';
import { matchCountText } from '../../../../../utils/match-count';
import type { PolicyDefinition } from '../../safeguards-types';
import { AddAnnotationModal } from './AddAnnotationModal';
import { annotationFields, annotationText, annotationTypeLabel } from './annotation-format';
import type { AnnotationDeletion, PolicyAnnotation } from './annotations-api';
import { useAnnotations, useDeleteAnnotation } from './annotations-queries';

/** Bedrock takes no more in one set. */
const MAX_ANNOTATIONS = 10;

/** An annotation has no ID, only its place in the set. */
type AnnotationRow = PolicyAnnotation & AnnotationDeletion;

function matchesAnnotation(
  annotation: AnnotationRow,
  rules: PolicyDefinition['rules'],
  text: string,
): boolean {
  const texts = annotationFields(annotation, rules).map(({ value }) => value);
  return [annotationTypeLabel(annotation.type), ...texts].some((shown) =>
    shown.toLowerCase().includes(text.toLowerCase()),
  );
}

interface AnnotationsSectionProps {
  policyId: string;
  workflowId: string;
  /** The rules that feedback can name. */
  rules: PolicyDefinition['rules'];
}

/** The annotations of a build. No build of the emulator applies them. */
export function AnnotationsSection({ policyId, workflowId, rules }: AnnotationsSectionProps) {
  const { data, error, isPending, refetch } = useAnnotations(policyId, workflowId);
  const deletion = useDeleteAnnotation(policyId, workflowId);
  const [selected, setSelected] = useState<AnnotationRow[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [deletingAnnotation, setDeletingAnnotation] = useState<AnnotationRow>();

  const rows: AnnotationRow[] = (data?.annotations ?? []).map((annotation, position) => ({
    ...annotation,
    position,
    hash: data?.hash ?? '',
  }));
  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } =
    useCollection(rows, {
      filtering: {
        filteringFunction: (annotation, text) => matchesAnnotation(annotation, rules, text),
        empty: (
          <EmptyState
            title="No annotations"
            description="Policy doesn't have any unapplied annotations."
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No annotation matches the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize: DEFAULT_PAGE_SIZE },
    });
  // A position of an older set can be another annotation now
  const [current] = selected.filter(({ hash }) => hash === data?.hash);

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="annotations"
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <>
      <Cards
        items={items}
        cardDefinition={{
          header: ({ type }) => annotationTypeLabel(type),
          sections: [
            {
              id: 'fields',
              content: (annotation) => (
                <KeyValuePairs items={annotationFields(annotation, rules)} />
              ),
            },
          ],
        }}
        cardsPerRow={[{ cards: 1 }]}
        variant="container"
        loading={isPending}
        loadingText="Loading annotations"
        empty={collectionProps.empty}
        selectionType="single"
        selectedItems={current ? [current] : []}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        trackBy={(annotation) => String(annotation.position)}
        ariaLabels={{
          selectionGroupLabel: 'Annotation selection',
          itemSelectionLabel: (_selection, annotation) => `Select ${annotationText(annotation)}`,
          cardsLabel: 'Unapplied annotations',
        }}
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find annotations"
            filteringAriaLabel="Find annotations"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        header={
          <Header
            counter={`(${rows.length})`}
            description="Corrections of the rules in your own words. The emulator stores them, but no build applies them."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <ButtonDropdown
                  items={[{ id: 'remove', text: 'Remove', disabled: !current }]}
                  onItemClick={() => setDeletingAnnotation(current)}
                >
                  Actions
                </ButtonDropdown>
                <Button
                  disabled={isPending || rows.length >= MAX_ANNOTATIONS}
                  disabledReason={isPending ? undefined : 'A build can have up to 10 annotations.'}
                  onClick={() => setIsAdding(true)}
                >
                  Add annotation
                </Button>
              </SpaceBetween>
            }
          >
            Unapplied annotations
          </Header>
        }
      />
      {isAdding && (
        <AddAnnotationModal
          policyId={policyId}
          workflowId={workflowId}
          rules={rules}
          onDismiss={() => setIsAdding(false)}
        />
      )}
      {deletingAnnotation && (
        <DeleteResourceModal
          resourceType="annotation"
          name={`"${annotationText(deletingAnnotation)}"`}
          deletion={deletion}
          variables={deletingAnnotation}
          onDismiss={() => setDeletingAnnotation(undefined)}
        />
      )}
    </>
  );
}
