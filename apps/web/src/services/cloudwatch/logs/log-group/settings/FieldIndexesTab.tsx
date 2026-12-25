import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../../../components/EmptyState';
import { LoadingState } from '../../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { formatDateTime } from '../../../../../utils/format';
import { DeleteSettingModal } from './DeleteSettingModal';
import { EditIndexPolicyModal } from './EditIndexPolicyModal';
import { useDeleteIndexPolicy, useFieldIndexes } from './log-settings-queries';

type OpenModal = 'edit' | 'delete' | null;

const SOURCE_LABELS: Record<string, string> = {
  LOG_GROUP: 'Log group',
  ACCOUNT: 'Account',
};

const TYPE_LABELS: Record<string, string> = {
  FIELD_INDEX: 'Field index',
  FACET: 'Facet',
};

const CATEGORY_LABELS: Record<string, string> = {
  AUTO: 'Automatic',
  CUSTOM: 'Custom',
  DEFAULT: 'Default',
  INACTIVE: 'Inactive',
};

export function FieldIndexesTab({ logGroupName }: { logGroupName: string }) {
  const { data, error, isPending, refetch } = useFieldIndexes(logGroupName);
  const deletion = useDeleteIndexPolicy(logGroupName);
  const [openModal, setOpenModal] = useState<OpenModal>(null);

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="field indexes"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading field indexes" />;

  const policy = data.indexPolicy;
  const ownsPolicy = policy?.source !== 'ACCOUNT';
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                {policy && ownsPolicy && (
                  <Button onClick={() => setOpenModal('delete')}>Delete</Button>
                )}
                <Button onClick={() => setOpenModal('edit')}>
                  {policy && ownsPolicy ? 'Edit' : 'Create field index policy'}
                </Button>
              </SpaceBetween>
            }
          >
            Field index policy
          </Header>
        }
      >
        {policy ? (
          <KeyValuePairs
            columns={3}
            items={[
              {
                label: 'Indexed fields',
                value: [...policy.fields, ...policy.typedFields].join(', '),
              },
              { label: 'Source', value: SOURCE_LABELS[policy.source] ?? policy.source },
              { label: 'Last updated', value: formatDateTime(policy.lastUpdateTime) },
            ]}
          />
        ) : (
          <EmptyState
            title="No field index policy"
            description="Index the fields your Logs Insights queries filter on."
          />
        )}
      </Container>
      <Table
        variant="container"
        header={<Header counter={`(${data.fieldIndexes.length})`}>Field indexes</Header>}
        items={data.fieldIndexes}
        trackBy="name"
        columnDefinitions={[
          { id: 'name', header: 'Field', cell: (index) => index.name, isRowHeader: true },
          { id: 'type', header: 'Type', cell: (index) => TYPE_LABELS[index.type] ?? index.type },
          {
            id: 'category',
            header: 'Category',
            cell: (index) => CATEGORY_LABELS[index.category] ?? index.category,
          },
          {
            id: 'lastScan',
            header: 'Last scan time',
            cell: (index) => formatDateTime(index.lastScanTime),
          },
          {
            id: 'lastEvent',
            header: 'Last event time',
            cell: (index) => formatDateTime(index.lastEventTime),
          },
        ]}
        empty={
          <EmptyState
            title="No field indexes"
            description="Fields appear here once the policy indexes them."
          />
        }
      />
      {openModal === 'edit' && (
        <EditIndexPolicyModal
          logGroupName={logGroupName}
          policy={ownsPolicy ? policy : null}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal === 'delete' && (
        <DeleteSettingModal
          setting="field index policy"
          logGroupName={logGroupName}
          deletion={deletion}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </SpaceBetween>
  );
}
