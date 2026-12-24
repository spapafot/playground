import { useCollection } from '@cloudscape-design/collection-hooks';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { HowItWorks } from '../components/HowItWorks';
import { matchesAny, PAGINATION_LABELS } from '../components/table-labels';
import { toolDescription, toolName, utcOffsetLabel } from '../tools-format';
import { BUILT_IN_CODE_INTERPRETER_ID, toolsPaths } from '../tools-paths';
import { useCodeInterpreter } from '../tools-queries';
import type { CodeInterpreter } from '../tools-types';
import { matchCountText } from '../../../../utils/match-count';

const DESCRIPTION =
  'Create a code interpreter and execute arbitrary Python, JavaScript, and TypeScript to run data analysis, calculations and code validations securely.';

const COLUMNS: TableProps.ColumnDefinition<CodeInterpreter>[] = [
  {
    id: 'name',
    header: 'Tool name',
    cell: (tool) => (
      <RouterLink href={toolsPaths.codeInterpreterDetails(tool.id)}>{toolName(tool)}</RouterLink>
    ),
    sortingComparator: (first, second) => toolName(first).localeCompare(toolName(second)),
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: toolDescription,
    sortingComparator: (first, second) =>
      toolDescription(first).localeCompare(toolDescription(second)),
  },
  // The console shows no date for the built-in code interpreter
  { id: 'createdAt', header: `Date created (${utcOffsetLabel()})`, cell: () => EMPTY_VALUE },
];

/**
 * The built-in code interpreter only. Custom ones (Create, Delete) are left out:
 * ListCodeInterpreters is a stub, so a created one could never be listed.
 */
export function CodeInterpreterPage() {
  const { data, error, isPending, refetch } = useCodeInterpreter(BUILT_IN_CODE_INTERPRETER_ID);
  const tools = data ? [data] : [];
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const { items, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(tools, {
      filtering: {
        filteringFunction: (tool, text) =>
          matchesAny([toolName(tool), toolDescription(tool)], text),
        noMatch: (
          <EmptyState title="No matches" description="No code interpreters match the filter." />
        ),
      },
      pagination: { pageSize },
      sorting: {},
    });

  return (
    <ContentLayout header={<Header variant="h1">Code interpreter</Header>}>
      <SpaceBetween size="l">
        <HowItWorks
          steps={[
            {
              title: 'Use built-in or custom',
              description:
                'Enable your AI agent to write and execute code securely in a sandbox environment to solve complex end-to-end tasks.',
            },
            {
              title: 'Write, execute and debug code',
              description:
                'Execute arbitrary Python, JavaScript, and TypeScript to run data analysis, calculations and code validations securely.',
            },
          ]}
        />
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="code interpreters"
            onRetry={() => void refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={COLUMNS}
          variant="container"
          resizableColumns
          trackBy="id"
          loading={isPending}
          loadingText="Loading code interpreters"
          ariaLabels={{ tableLabel: 'Code interpreters' }}
          header={
            <Header
              counter={`(${tools.length})`}
              info={<InfoLink topic="Code interpreter" />}
              description={DESCRIPTION}
            >
              Code interpreter
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find resources"
              filteringAriaLabel="Find resources"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel="code interpreters"
              onPageSizeChange={setPageSize}
            />
          }
        />
      </SpaceBetween>
    </ContentLayout>
  );
}
