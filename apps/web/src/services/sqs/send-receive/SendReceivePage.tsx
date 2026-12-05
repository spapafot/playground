import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { useQueue } from '../../../api/queries';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ReceiveMessagesContainer } from './ReceiveMessagesContainer';
import { SendMessageContainer } from './SendMessageContainer';

export function SendReceivePage() {
  const { name: queueName = '' } = useParams();
  const { data: queue, error, isPending, refetch } = useQueue(queueName);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={
            'Use this page to send, retrieve and view messages, helping you experiment with ' +
            'various queue features.'
          }
        >
          Send and receive messages
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert error={error} resourceLabel="queue" onRetry={() => void refetch()} />
        )}
        {isPending && <LoadingState text="Loading queue" />}
        {queue && <SendMessageContainer queue={queue} />}
        {queue && <ReceiveMessagesContainer queue={queue} />}
      </SpaceBetween>
    </ContentLayout>
  );
}
