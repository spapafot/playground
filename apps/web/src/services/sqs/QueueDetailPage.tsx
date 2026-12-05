import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useQueue } from '../../api/queries';
import { LoadingState } from '../../components/LoadingState';
import { ResourceErrorAlert } from '../../components/ResourceErrorAlert';
import { useNotifications } from '../../shell/notifications';
import { DeleteQueueModal, PurgeQueueModal } from './QueueConfirmationModals';
import { QueueDetailsContainer } from './QueueDetailsContainer';
import { QueueTabs } from './QueueTabs';
import { sqsPaths } from './sqs-paths';

type OpenModal = 'none' | 'delete' | 'purge';

export function QueueDetailPage() {
  const { name: queueName = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const { data: queue, error, isPending, refetch } = useQueue(queueName);
  const [openModal, setOpenModal] = useState<OpenModal>('none');

  function reportRedriveUnsupported(): void {
    notify({
      id: 'dlq-redrive-unsupported',
      type: 'info',
      header: 'Not supported by Playground yet',
      content: 'Dead-letter queue redrive is not available.',
    });
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => navigate(sqsPaths.editQueue(queueName))}>Edit</Button>
              <Button onClick={() => setOpenModal('delete')}>Delete</Button>
              <Button onClick={() => setOpenModal('purge')}>Purge</Button>
              <Button onClick={() => navigate(sqsPaths.sendReceive(queueName))}>
                Send and receive messages
              </Button>
              <Button onClick={reportRedriveUnsupported}>Start DLQ redrive</Button>
            </SpaceBetween>
          }
        >
          {queueName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert error={error} resourceLabel="queue" onRetry={() => void refetch()} />
        )}
        {isPending && <LoadingState text="Loading queue" />}
        {queue && <QueueDetailsContainer queue={queue} />}
        {queue && <QueueTabs queue={queue} />}
      </SpaceBetween>
      {openModal === 'delete' && (
        <DeleteQueueModal
          queueName={queueName}
          onDismiss={() => setOpenModal('none')}
          onDeleted={() => navigate(sqsPaths.queues)}
        />
      )}
      {openModal === 'purge' && (
        <PurgeQueueModal queueName={queueName} onDismiss={() => setOpenModal('none')} />
      )}
    </ContentLayout>
  );
}
