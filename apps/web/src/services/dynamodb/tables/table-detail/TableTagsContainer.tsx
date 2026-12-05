import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { fromTagMap, type TagDraft } from '../../../../utils/tags';
import { LastUpdated } from '../../components/LastUpdated';
import type { TableDetail } from '../../dynamodb-types';
import { ManageTagsModal } from '../ManageTagsModal';
import type { TableRefresh } from './table-refresh';

interface TableTagsContainerProps {
  table: TableDetail;
  refresh: TableRefresh;
}

function matchesTag(tag: TagDraft, filteringText: string): boolean {
  const text = filteringText.trim().toLowerCase();
  return tag.key.toLowerCase().includes(text) || tag.value.toLowerCase().includes(text);
}

export function TableTagsContainer({ table, refresh }: TableTagsContainerProps) {
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const tags = fromTagMap(table.tags);
  const manageTagsButton = <Button onClick={() => setIsManageOpen(true)}>Manage tags</Button>;

  const { items, actions, collectionProps, filterProps, paginationProps } = useCollection(tags, {
    filtering: {
      filteringFunction: matchesTag,
      empty: (
        <Box textAlign="center" color="inherit" padding={{ vertical: 'm' }}>
          <SpaceBetween size="xs">
            <Box variant="strong" color="inherit">
              No tags are associated with the resource.
            </Box>
            {manageTagsButton}
          </SpaceBetween>
        </Box>
      ),
      noMatch: (
        <EmptyState
          title="No matches"
          description="No tags match the filter."
          action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
        />
      ),
    },
    pagination: { pageSize },
    sorting: { defaultState: { sortingColumn: { sortingField: 'key' } } },
  });

  return (
    <>
      <Table
        {...collectionProps}
        variant="container"
        items={items}
        trackBy="key"
        ariaLabels={{ tableLabel: 'Tags' }}
        columnDefinitions={[
          {
            id: 'key',
            header: 'Key',
            cell: (tag) => tag.key,
            sortingField: 'key',
            isRowHeader: true,
          },
          {
            id: 'value',
            header: 'Value',
            cell: (tag) => tag.value || EMPTY_VALUE,
            sortingField: 'value',
          },
        ]}
        header={
          <Header
            variant="h2"
            counter={`(${tags.length})`}
            info={<InfoLink topic="Tags" />}
            description="Tags are labels you assign to AWS resources that allow you to manage, identify, organize, search for, and filter those resources."
            actions={
              <SpaceBetween direction="horizontal" size="xs" alignItems="center">
                <LastUpdated {...refresh} refreshAriaLabel="Refresh table tags" />
                {manageTagsButton}
              </SpaceBetween>
            }
          >
            Tags
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find tags"
            filteringAriaLabel="Find tags"
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="tags"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {isManageOpen && (
        <ManageTagsModal tableName={table.name} onDismiss={() => setIsManageOpen(false)} />
      )}
    </>
  );
}
