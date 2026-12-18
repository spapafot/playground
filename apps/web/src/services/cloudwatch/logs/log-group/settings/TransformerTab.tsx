import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../../../components/EmptyState';
import { LoadingState } from '../../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { formatDateTime } from '../../../../../utils/format';
import { DeleteSettingModal } from './DeleteSettingModal';
import { EditTransformerModal } from './EditTransformerModal';
import { useDeleteTransformer, useTransformer } from './log-settings-queries';
import { processorName, processorSettings } from './transformer-form';

type OpenModal = 'edit' | 'delete' | null;

export function TransformerTab({ logGroupName }: { logGroupName: string }) {
  const { data: transformer, error, isPending, refetch } = useTransformer(logGroupName);
  const deletion = useDeleteTransformer(logGroupName);
  const [openModal, setOpenModal] = useState<OpenModal>(null);

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="transformer"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading transformer" />;

  const rows = (transformer?.processors ?? []).map((processor, index) => ({
    order: index + 1,
    processor,
  }));
  return (
    <>
      <Table
        variant="container"
        items={rows}
        trackBy="order"
        header={
          <Header
            counter={transformer ? `(${rows.length})` : undefined}
            description={
              transformer
                ? `Last modified ${formatDateTime(transformer.lastModifiedTime ?? transformer.creationTime)}`
                : 'A transformer parses and changes log events as they are ingested.'
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                {transformer && <Button onClick={() => setOpenModal('delete')}>Delete</Button>}
                <Button onClick={() => setOpenModal('edit')}>
                  {transformer ? 'Edit' : 'Create transformer'}
                </Button>
              </SpaceBetween>
            }
          >
            Transformer
          </Header>
        }
        columnDefinitions={[
          { id: 'order', header: 'Order', cell: (row) => row.order },
          { id: 'name', header: 'Processor', cell: (row) => processorName(row.processor) },
          { id: 'settings', header: 'Settings', cell: (row) => processorSettings(row.processor) },
        ]}
        empty={
          <EmptyState title="No transformer" description="This log group has no transformer." />
        }
      />
      {openModal === 'edit' && (
        <EditTransformerModal
          logGroupName={logGroupName}
          processors={transformer?.processors ?? null}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal === 'delete' && (
        <DeleteSettingModal
          setting="transformer"
          logGroupName={logGroupName}
          deletion={deletion}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </>
  );
}
