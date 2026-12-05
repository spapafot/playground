import Button from '@cloudscape-design/components/button';

import { EmptyState } from '../../../../components/EmptyState';

/** The aria labels of every groups table's pagination. */
export const PAGINATION_LABELS = {
  nextPageLabel: 'Next page',
  previousPageLabel: 'Previous page',
  pageLabel: (pageNumber: number) => `Page ${pageNumber}`,
};

/** "(5)", or "(2/5)" while rows are selected, as the console counts multi-selection tables. */
export function formatCounter(totalCount: number, selectedCount: number): string {
  return selectedCount > 0 ? `(${selectedCount}/${totalCount})` : `(${totalCount})`;
}

interface NoMatchProps {
  /** Plural, for example "subnet groups". */
  resourceLabel: string;
  onClear: () => void;
}

export function NoMatch({ resourceLabel, onClear }: NoMatchProps) {
  return (
    <EmptyState
      title="No matches"
      description={`No ${resourceLabel} match the filter.`}
      action={<Button onClick={onClear}>Clear filter</Button>}
    />
  );
}

/** "1 match" or "2 matches" under a text filter. */
export function matchesCountText(count: number | undefined): string {
  return `${count ?? 0} ${count === 1 ? 'match' : 'matches'}`;
}
