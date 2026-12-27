import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../../../components/DeleteResourceModal';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../../config';
import type { PolicyDefinition } from '../../safeguards-types';
import { AddAnnotationModal } from './AddAnnotationModal';
import { annotatedRules, annotationText, annotationTypeLabel } from './annotation-format';
import type { AnnotationDeletion, PolicyAnnotation } from './annotations-api';
import { useAnnotations, useDeleteAnnotation } from './annotations-queries';

/** Bedrock takes no more in one set. */
const MAX_ANNOTATIONS = 10;

/** An annotation has no ID, only its place in the set. */
type AnnotationRow = PolicyAnnotation & AnnotationDeletion;

const COLUMNS: TableProps.ColumnDefinition<AnnotationRow>[] = [
  {
    id: 'type',
    header: 'Annotation type',
    cell: (annotation) => annotationTypeLabel(annotation.type),
    isRowHeader: true,
  },
  { id: 'text', header: 'Annotation', cell: annotationText },
  {
    id: 'rules',
    header: 'Rules',
    cell: (annotation) => annotatedRules(annotation).join(', ') || EMPTY_VALUE,
  },
];

interface AnnotationsSectionProps {
  policyId: string;
  workflowId: string;
  /** The rules that feedback can name. */
  rules: PolicyDefinition['rules'];
}

/** The annotations of a build, built without a capture. */
export function AnnotationsSection({ policyId, workflowId, rules }: AnnotationsSectionProps) {
  const { data, error, isPending, refetch } = useAnnotations(policyId, workflowId);
  const deletion = useDeleteAnnotation(policyId, workflowId);
  const [selected, setSelected] = useState<AnnotationRow[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [deletingAnnotation, setDeletingAnnotation] = useState<AnnotationRow>();

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="annotations"
        onRetry={() => void refetch()}
      />
    );
  }

  const rows = (data?.annotations ?? []).map((annotation, position) => ({
    ...annotation,
    position,
    hash: data?.hash ?? '',
  }));
  // A position of an older set can be another annotation now
  const [current] = selected.filter(({ hash }) => hash === data?.hash);

  return (
    <>
      <Table
        items={rows}
        columnDefinitions={COLUMNS}
        loading={isPending}
        loadingText="Loading annotations"
        wrapLines
        selectionType="single"
        selectedItems={current ? [current] : []}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        trackBy={(annotation) => String(annotation.position)}
        ariaLabels={{
          selectionGroupLabel: 'Annotation selection',
          itemSelectionLabel: (_selection, annotation) => `Select ${annotationText(annotation)}`,
          tableLabel: 'Annotations',
        }}
        header={
          <Header
            counter={`(${rows.length})`}
            description="Corrections of the rules in your own words. The emulator stores them, but no build applies them."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!current} onClick={() => setDeletingAnnotation(current)}>
                  Delete
                </Button>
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
            Annotations
          </Header>
        }
        empty={
          <Box textAlign="center" color="inherit">
            <b>No annotations</b>
            <Box variant="p" color="inherit">
              Describe a rule that is missing or wrong.
            </Box>
          </Box>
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
