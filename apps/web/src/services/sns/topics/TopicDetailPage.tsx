import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { topicNameFromArn } from '../sns-format';
import { snsPaths } from '../sns-paths';
import { useTopic } from '../sns-queries';
import { DeleteTopicModal } from './DeleteTopicModal';
import { TopicDetailsContainer } from './TopicDetailsContainer';
import { TopicNotFound } from './TopicNotFound';
import { TopicTabs } from './TopicTabs';

export function TopicDetailPage() {
  const { arn: topicArn = '' } = useParams();
  const navigate = useNavigate();
  const { data: topic, error, isPending, refetch } = useTopic(topicArn);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const topicName = topicNameFromArn(topicArn);

  if (isNotFound(error)) {
    return <TopicNotFound topicArn={topicArn} />;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => navigate(snsPaths.editTopic(topicArn))}>Edit</Button>
              <Button onClick={() => setIsDeleteModalOpen(true)}>Delete</Button>
              <Button onClick={() => navigate(snsPaths.publish(topicArn))}>Publish message</Button>
            </SpaceBetween>
          }
        >
          {topicName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert error={error} resourceLabel="topic" onRetry={() => void refetch()} />
        )}
        {isPending && <LoadingState text="Loading topic" />}
        {topic && <TopicDetailsContainer topic={topic} />}
        {topic && <TopicTabs topic={topic} />}
      </SpaceBetween>
      {isDeleteModalOpen && (
        <DeleteTopicModal
          topic={{ name: topicName, arn: topicArn }}
          onDismiss={() => setIsDeleteModalOpen(false)}
          onDeleted={() => navigate(snsPaths.topics)}
        />
      )}
    </ContentLayout>
  );
}
