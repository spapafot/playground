import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import Toggle from '@cloudscape-design/components/toggle';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { EmptyState } from '../../../../components/EmptyState';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { type ParameterGroupKind, rdsPaths } from '../../rds-paths';
import { matchesCountText, NoMatch, PAGINATION_LABELS } from '../components/table-parts';
import { formatValue, PARAMETER_GROUP_TYPE_LABELS } from '../groups-format';
import { useParameterGroup, useParameters } from '../groups-queries';
import type { ParameterGroup } from '../groups-types';
import {
  type ComparedParameter,
  compareParameters,
  matchesComparedParameter,
} from './compare-parameters';
import { ParameterGroupNotFound } from './ParameterGroupNotFound';

const COLUMN_WIDTHS = { name: 280, value: 280, description: 420 };

function ComparedValue({ value }: { value: string | null | undefined }) {
  if (value === undefined) {
    return <Box color="text-status-inactive">Not in this group</Box>;
  }
  return formatValue(value);
}

function comparisonColumns(
  first: ParameterGroup,
  second: ParameterGroup,
): TableProps.ColumnDefinition<ComparedParameter>[] {
  return [
    {
      id: 'name',
      header: 'Name',
      cell: (parameter) => parameter.name,
      sortingField: 'name',
      isRowHeader: true,
      width: COLUMN_WIDTHS.name,
    },
    {
      id: 'first',
      header: first.name,
      cell: (parameter) => <ComparedValue value={parameter.first} />,
      width: COLUMN_WIDTHS.value,
    },
    {
      id: 'second',
      header: second.name,
      cell: (parameter) => <ComparedValue value={parameter.second} />,
      width: COLUMN_WIDTHS.value,
    },
    {
      id: 'description',
      header: 'Description',
      cell: (parameter) => formatValue(parameter.description),
      width: COLUMN_WIDTHS.description,
    },
  ];
}

interface ComparisonProps {
  first: ParameterGroup;
  second: ParameterGroup;
}

function ComparisonTable({ first, second }: ComparisonProps) {
  const firstParameters = useParameters(first.kind, first.name);
  const secondParameters = useParameters(second.kind, second.name);
  const [showsOnlyDifferences, setShowsOnlyDifferences] = useState(true);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const error = firstParameters.error ?? secondParameters.error;
  const isPending = firstParameters.isPending || secondParameters.isPending;
  const columns = useMemo(() => comparisonColumns(first, second), [first, second]);
  const rows = useMemo(
    () =>
      firstParameters.data && secondParameters.data
        ? compareParameters(firstParameters.data, secondParameters.data).filter(
            (parameter) => parameter.isDifferent || !showsOnlyDifferences,
          )
        : [],
    [firstParameters.data, secondParameters.data, showsOnlyDifferences],
  );
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(rows, {
      filtering: {
        filteringFunction: matchesComparedParameter,
        empty: (
          <EmptyState
            title="No differences"
            description="Every parameter has the same value in both groups."
          />
        ),
        noMatch: <NoMatch resourceLabel="parameters" onClear={() => actions.setFiltering('')} />,
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
    });

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="parameters"
        onRetry={() => {
          void firstParameters.refetch();
          void secondParameters.refetch();
        }}
      />
    );
  }

  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={columns}
      variant="container"
      resizableColumns
      wrapLines
      trackBy="name"
      loading={isPending}
      loadingText="Loading parameters"
      ariaLabels={{ tableLabel: 'Compared parameters' }}
      header={
        <Header
          counter={`(${rows.length})`}
          actions={
            <Toggle
              checked={showsOnlyDifferences}
              onChange={({ detail }) => setShowsOnlyDifferences(detail.checked)}
            >
              Show only differences
            </Toggle>
          }
        >
          Parameters
        </Header>
      }
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder="Filter parameters"
          filteringAriaLabel="Filter parameters"
          countText={matchesCountText(filteredItemsCount)}
        />
      }
      pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
      preferences={
        <TablePreferences
          pageSize={pageSize}
          resourceLabel="parameters"
          onPageSizeChange={setPageSize}
        />
      }
    />
  );
}

function GroupLink({ group }: { group: ParameterGroup }) {
  return (
    <RouterLink href={rdsPaths.parameterGroup(group.kind, group.name)}>{group.name}</RouterLink>
  );
}

interface CompareGroupsProps {
  kind: ParameterGroupKind;
  firstName: string;
  secondName: string;
}

function CompareGroups({ kind, firstName, secondName }: CompareGroupsProps) {
  const first = useParameterGroup(kind, firstName);
  const second = useParameterGroup(kind, secondName);

  if (isNotFound(first.error)) return <ParameterGroupNotFound name={firstName} />;
  if (isNotFound(second.error)) return <ParameterGroupNotFound name={secondName} />;
  const error = first.error ?? second.error;
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="parameter groups"
        onRetry={() => {
          void first.refetch();
          void second.refetch();
        }}
      />
    );
  }
  if (!first.data || !second.data) return <LoadingState text="Loading parameter groups" />;

  return (
    <SpaceBetween size="l">
      <Header variant="h1">Compare parameter groups</Header>
      <Container header={<Header variant="h2">Parameter groups</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'First parameter group', value: <GroupLink group={first.data} /> },
            { label: 'Family', value: formatValue(first.data.family) },
            { label: 'Type', value: PARAMETER_GROUP_TYPE_LABELS[first.data.kind] },
            { label: 'Second parameter group', value: <GroupLink group={second.data} /> },
            { label: 'Family', value: formatValue(second.data.family) },
            { label: 'Type', value: PARAMETER_GROUP_TYPE_LABELS[second.data.kind] },
          ]}
        />
      </Container>
      <ComparisonTable first={first.data} second={second.data} />
    </SpaceBetween>
  );
}

/** "Compare" of two parameter groups of one type (built without a capture). */
export function CompareParameterGroupsPage() {
  const [searchParams] = useSearchParams();
  const kind = searchParams.get('type');
  const firstName = searchParams.get('first');
  const secondName = searchParams.get('second');

  if ((kind !== 'instance' && kind !== 'cluster') || !firstName || !secondName) {
    return (
      <NotFoundState
        title="No parameter groups to compare"
        message="Select two parameter groups of the same type in the list, and then choose Compare."
        backHref={rdsPaths.parameterGroups}
        backText="View parameter groups"
      />
    );
  }
  return <CompareGroups kind={kind} firstName={firstName} secondName={secondName} />;
}
