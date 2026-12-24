import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { lambdaPaths } from '../lambda-paths';
import type { FunctionDetail } from '../lambda-types';
import { matchCountText } from '../../../utils/match-count';

interface Variable {
  key: string;
  value: string;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<Variable>[] = [
  { id: 'key', header: 'Key', cell: (item) => item.key, sortingField: 'key', isRowHeader: true },
  { id: 'value', header: 'Value', cell: (item) => item.value, sortingField: 'value' },
];
const PAGE_SIZE = 20;

export function EnvironmentVariablesSection({
  functionDetail,
  readOnly = false,
}: {
  functionDetail: FunctionDetail;
  readOnly?: boolean;
}) {
  const navigate = useNavigate();
  const goToEdit = () =>
    navigate(lambdaPaths.editEnvironmentVariables(functionDetail.functionName));
  const variables = Object.entries(functionDetail.environment).map(([key, value]) => ({
    key,
    value,
  }));
  const { items, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(variables, {
      filtering: {
        filteringFunction: (item, text) =>
          `${item.key} ${item.value}`.toLowerCase().includes(text.trim().toLowerCase()),
        empty: (
          <EmptyState
            title="No environment variables"
            description="No environment variables associated with this function."
            action={!readOnly && <Button onClick={goToEdit}>Edit environment variables</Button>}
          />
        ),
        noMatch: <EmptyState title="No matches" description="No variables match the search." />,
      },
      pagination: { pageSize: PAGE_SIZE },
      sorting: {},
    });

  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={COLUMN_DEFINITIONS}
      wrapLines
      ariaLabels={{ tableLabel: 'Environment variables' }}
      header={
        <Header
          variant="h2"
          counter={`(${variables.length})`}
          description={
            functionDetail.kmsKeyArn
              ? `The environment variables below are encrypted at rest with the key ${functionDetail.kmsKeyArn}.`
              : 'The environment variables below are encrypted at rest with the default Lambda service key.'
          }
          actions={!readOnly && <Button onClick={goToEdit}>Edit</Button>}
        >
          Environment variables
        </Header>
      }
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder="Search by attributes or search by keyword"
          filteringAriaLabel="Search environment variables"
          countText={matchCountText(filteredItemsCount)}
        />
      }
      pagination={<Pagination {...paginationProps} />}
    />
  );
}
