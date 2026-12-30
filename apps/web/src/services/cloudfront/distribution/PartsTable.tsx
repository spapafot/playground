import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { useDistribution, useDistributionChange } from '../cloudfront-queries';
import type { DistributionDetail } from '../cloudfront-types';

interface PartsTableProps<Part> {
  distributionId: string;
  title: string;
  info?: ReactNode;
  /** One of them, for example "origin". */
  partLabel: string;
  getParts: (distribution: DistributionDetail) => Part[];
  getName: (part: Part) => string;
  getSearchTexts: (part: Part) => string[];
  columnDefinitions: TableProps.ColumnDefinition<Part>[];
  createPath: string;
  createText: string;
  /** The second table of a tab has a normal button, as in the console. */
  createVariant?: 'primary' | 'normal';
  editPath: (part: Part) => string;
  onDelete: (part: Part) => Promise<unknown>;
  /** Why this part can't be deleted now. */
  getDeleteProblem?: (part: Part) => string | undefined;
  emptyTitle: string;
  emptyDescription: string;
}

/** One kind of part of a distribution, such as its origins, with "Edit", "Delete" and "Create". */
export function PartsTable<Part>({
  distributionId,
  title,
  info,
  partLabel,
  getParts,
  getName,
  getSearchTexts,
  columnDefinitions,
  createPath,
  createText,
  createVariant = 'primary',
  editPath,
  onDelete,
  getDeleteProblem,
  emptyTitle,
  emptyDescription,
}: PartsTableProps<Part>) {
  const navigate = useNavigate();
  const query = useDistribution(distributionId);
  const deletion = useDistributionChange(onDelete);
  // The refreshed list drops the row before the dialog closes, so the dialog has its own copy
  const [toDelete, setToDelete] = useState<Part | null>(null);
  const createButton = (variant: 'primary' | 'normal') => (
    <Button variant={variant} onClick={() => navigate(createPath)}>
      {createText}
    </Button>
  );

  return (
    <>
      <ResourceTable
        variant="container"
        title={title}
        info={info}
        query={{ ...query, data: query.data && getParts(query.data) }}
        columnDefinitions={columnDefinitions}
        getKey={getName}
        getName={getName}
        getSearchTexts={getSearchTexts}
        isSelectable
        renderActions={(selected) => {
          const problem = selected && getDeleteProblem?.(selected);
          return (
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!selected} onClick={() => selected && navigate(editPath(selected))}>
                Edit
              </Button>
              <Button
                disabled={!selected || problem !== undefined}
                disabledReason={problem}
                onClick={() => selected && setToDelete(selected)}
              >
                Delete
              </Button>
              {createButton(createVariant)}
            </SpaceBetween>
          );
        }}
        emptyTitle={emptyTitle}
        emptyDescription={emptyDescription}
        emptyAction={createButton('normal')}
      />
      {toDelete && (
        <DeleteResourceModal
          resourceType={partLabel}
          name={getName(toDelete)}
          deletion={deletion}
          variables={toDelete}
          onDismiss={() => setToDelete(null)}
        />
      )}
    </>
  );
}
