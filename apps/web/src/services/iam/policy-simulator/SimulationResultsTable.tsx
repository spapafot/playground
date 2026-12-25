import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';

import { EmptyState } from '../../../components/EmptyState';
import { EMPTY_VALUE } from '../../../config';
import { matchCountText } from '../../../utils/match-count';
import type { SimulationDecision, SimulationResult } from './policy-simulator-api';

const DECISIONS: Record<SimulationDecision, { type: StatusIndicatorProps.Type; label: string }> = {
  allowed: { type: 'success', label: 'Allowed' },
  explicitDeny: { type: 'error', label: 'Explicitly denied' },
  implicitDeny: { type: 'stopped', label: 'Implicitly denied' },
};

function formatList(values: string[]): string {
  return values.length > 0 ? values.join(', ') : EMPTY_VALUE;
}

function formatBoundary(allowed: boolean | null): string {
  if (allowed === null) return EMPTY_VALUE;
  return allowed ? 'Allows' : 'Does not allow';
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<SimulationResult>[] = [
  { id: 'action', header: 'Action', cell: (result) => result.action, sortingField: 'action' },
  { id: 'resource', header: 'Resource', cell: (result) => result.resource },
  {
    id: 'decision',
    header: 'Decision',
    cell: (result) => {
      const decision = DECISIONS[result.decision] ?? { type: 'info', label: result.decision };
      return <StatusIndicator type={decision.type}>{decision.label}</StatusIndicator>;
    },
    sortingField: 'decision',
  },
  {
    id: 'matchedPolicies',
    header: 'Matched policies',
    cell: (result) => formatList(result.matchedPolicies),
  },
  {
    id: 'permissionsBoundary',
    header: 'Permissions boundary',
    cell: (result) => formatBoundary(result.allowedByPermissionsBoundary),
  },
  {
    id: 'missingContextValues',
    header: 'Missing context values',
    cell: (result) => formatList(result.missingContextValues),
  },
];

function matchesResult(result: SimulationResult, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [result.action, result.resource, ...result.matchedPolicies].some((text) =>
    text.toLowerCase().includes(searchText),
  );
}

interface SimulationResultsTableProps {
  /** Null before the first simulation. */
  results: SimulationResult[] | null;
  loading: boolean;
}

/** One row per action and resource, as the simulator answers them. */
export function SimulationResultsTable({ results, loading }: SimulationResultsTableProps) {
  const { items, actions, collectionProps, filterProps, filteredItemsCount } = useCollection(
    results ?? [],
    {
      filtering: {
        filteringFunction: matchesResult,
        empty: (
          <EmptyState
            title="No results"
            description="Run a simulation to see whether each action is allowed."
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="We can't find a match."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: {},
    },
  );
  const count = results?.length ?? 0;
  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={COLUMN_DEFINITIONS}
      trackBy={(result) => `${result.action} ${result.resource}`}
      variant="container"
      resizableColumns
      wrapLines
      loading={loading}
      loadingText="Running the simulation"
      header={
        <Header
          variant="h2"
          counter={results ? `(${count})` : undefined}
          description="Allowed: a statement allows the action and nothing denies it. Explicitly denied: a statement denies it. Implicitly denied: no statement allows it, or the permissions boundary does not."
        >
          Results
        </Header>
      }
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder="Find results"
          filteringAriaLabel="Find results"
          countText={matchCountText(filteredItemsCount)}
        />
      }
    />
  );
}
