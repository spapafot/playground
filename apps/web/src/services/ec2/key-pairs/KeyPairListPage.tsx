import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { ManageTagsModal } from '../components/ManageTagsModal';
import { useEc2Collection } from '../components/use-ec2-collection';
import { formatListDate, formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { DeleteKeyPairsModal } from './DeleteKeyPairsModal';
import { useKeyPairs } from './key-pairs-queries';
import type { KeyPairSummary } from './key-pair-types';

export function KeyPairListPage() {
  const navigate = useNavigate();
  const keyPairs = useKeyPairs();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [deletingKeyPairs, setDeletingKeyPairs] = useState<readonly KeyPairSummary[]>([]);
  const [taggingKeyPair, setTaggingKeyPair] = useState<KeyPairSummary | null>(null);
  const collection = useEc2Collection(keyPairs.data, {
    filteringProperties: [
      {
        key: 'keyName',
        propertyLabel: 'Name',
        groupValuesLabel: 'Name values',
        operators: [':', '!:', '=', '!='],
      },
      {
        key: 'keyType',
        propertyLabel: 'Type',
        groupValuesLabel: 'Type values',
        operators: ['=', '!='],
      },
      {
        key: 'keyFingerprint',
        propertyLabel: 'Fingerprint',
        groupValuesLabel: 'Fingerprint values',
        operators: [':', '='],
      },
      {
        key: 'keyPairId',
        propertyLabel: 'ID',
        groupValuesLabel: 'ID values',
        operators: [':', '='],
      },
    ],
    filteringPlaceholder: 'Filter Key Pair by attribute or tag',
    empty: (
      <EmptyState
        title="No key pairs to display"
        description="You don't have any key pairs in this Region."
        action={<Button onClick={() => navigate(ec2Paths.createKeyPair)}>Create key pair</Button>}
      />
    ),
    trackBy: 'keyPairId',
    pageSize,
    defaultSorting: { sortingColumn: { sortingField: 'keyName' } },
  });
  const selectedItems = collection.collectionProps.selectedItems ?? [];
  const total = keyPairs.data?.length ?? 0;

  return (
    <>
      {keyPairs.error && (
        <ResourceErrorAlert
          error={keyPairs.error}
          resourceLabel="key pairs"
          onRetry={() => void keyPairs.refetch()}
        />
      )}
      <Table
        {...collection.collectionProps}
        items={collection.items}
        selectionType="multi"
        variant="full-page"
        loading={keyPairs.isPending}
        loadingText="Loading key pairs"
        ariaLabels={{
          selectionGroupLabel: 'Key pair selection',
          allItemsSelectionLabel: () => 'Select all key pairs',
          itemSelectionLabel: (_selection, keyPair) => `Select ${keyPair.keyName}`,
        }}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: (keyPair) => keyPair.keyName,
            sortingField: 'keyName',
            isRowHeader: true,
          },
          {
            id: 'type',
            header: 'Type',
            cell: (keyPair) => formatValue(keyPair.keyType),
            sortingField: 'keyType',
          },
          {
            id: 'created',
            header: 'Created',
            cell: (keyPair) => formatListDate(keyPair.createTime),
            sortingField: 'createTime',
          },
          {
            id: 'fingerprint',
            header: 'Fingerprint',
            cell: (keyPair) => formatValue(keyPair.keyFingerprint),
          },
          {
            id: 'id',
            header: 'ID',
            cell: (keyPair) => keyPair.keyPairId,
            sortingField: 'keyPairId',
          },
        ]}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={total > 0 ? `(${total})` : undefined}
            info={<InfoLink topic="Key pairs" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh key pairs"
                  loading={keyPairs.isFetching && !keyPairs.isPending}
                  onClick={() => void keyPairs.refetch()}
                />
                <ButtonDropdown
                  items={[
                    { id: 'import', text: 'Import key pair' },
                    { id: 'tags', text: 'Manage tags', disabled: selectedItems.length !== 1 },
                    { id: 'delete', text: 'Delete', disabled: selectedItems.length === 0 },
                  ]}
                  onItemClick={({ detail }) => {
                    if (detail.id === 'import') navigate(ec2Paths.importKeyPair);
                    if (detail.id === 'tags') setTaggingKeyPair(selectedItems[0] ?? null);
                    if (detail.id === 'delete') setDeletingKeyPairs(selectedItems);
                  }}
                >
                  Actions
                </ButtonDropdown>
                <Button variant="primary" onClick={() => navigate(ec2Paths.createKeyPair)}>
                  Create key pair
                </Button>
              </SpaceBetween>
            }
          >
            Key pairs
          </Header>
        }
        filter={
          <PropertyFilter
            {...collection.propertyFilterProps}
            filteringAriaLabel="Search for key pairs"
          />
        }
        pagination={<Pagination {...collection.paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="key pairs"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {taggingKeyPair && (
        <ManageTagsModal
          resourceId={taggingKeyPair.keyPairId}
          tags={taggingKeyPair.tags}
          invalidates={['key-pairs']}
          onDismiss={() => setTaggingKeyPair(null)}
        />
      )}
      {deletingKeyPairs.length > 0 && (
        <DeleteKeyPairsModal
          keyPairs={deletingKeyPairs}
          onDismiss={() => setDeletingKeyPairs([])}
          onDeleted={(keyPairIds) =>
            collection.actions.setSelectedItems(
              selectedItems.filter((keyPair) => !keyPairIds.includes(keyPair.keyPairId)),
            )
          }
        />
      )}
    </>
  );
}
