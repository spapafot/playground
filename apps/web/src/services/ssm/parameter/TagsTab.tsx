import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { matchCountText } from '../../../utils/match-count';
import { fromTagMap } from '../../../utils/tags';
import { useParameterTags } from '../ssm-queries';
import { ManageTagsModal } from './ManageTagsModal';

/** The shared TagsTable has no description, and the console shows no count here. */
export function TagsTab({ parameterName }: { parameterName: string }) {
  const { data: tags, error, isPending, refetch } = useParameterTags(parameterName);
  const [isEditing, setIsEditing] = useState(false);
  const { items, collectionProps, filterProps, filteredItemsCount } = useCollection(
    fromTagMap(tags ?? {}),
    {
      filtering: {
        fields: ['key', 'value'],
        empty: <EmptyState title="No tags" description="No tags associated with the resource." />,
        noMatch: <EmptyState title="No matches" description="No tags match the search." />,
      },
      sorting: {},
    },
  );

  if (error && !tags) {
    return <ResourceErrorAlert error={error} resourceLabel="tags" onRetry={() => void refetch()} />;
  }
  return (
    <SpaceBetween size="m">
      <Table
        {...collectionProps}
        items={items}
        trackBy="key"
        loading={isPending}
        loadingText="Loading tags"
        enableKeyboardNavigation
        ariaLabels={{ tableLabel: 'Tags' }}
        header={
          <Header
            description="You can use tags to organize and restrict access to your parameter."
            actions={
              <Button variant="primary" disabled={!tags} onClick={() => setIsEditing(true)}>
                Manage tags
              </Button>
            }
          >
            Tags
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringAriaLabel="Filter tags"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        columnDefinitions={[
          {
            id: 'key',
            header: 'Key',
            cell: ({ key }) => key,
            sortingField: 'key',
            isRowHeader: true,
          },
          {
            id: 'value',
            header: 'Value',
            cell: ({ value }) => value || EMPTY_VALUE,
            sortingField: 'value',
          },
        ]}
      />
      {isEditing && tags && (
        <ManageTagsModal
          parameterName={parameterName}
          tags={tags}
          onDismiss={() => setIsEditing(false)}
        />
      )}
    </SpaceBetween>
  );
}
