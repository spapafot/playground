import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useQueue } from '../../../api/queries';
import type { QueueDetail } from '../../../api/types';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useSubscribeToTopic, useTopicOptions } from '../queue-integrations-queries';
import { sqsPaths } from '../sqs-paths';
import '../sqs-forms.css';

function SubscribeForm({ queue }: { queue: QueueDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const topics = useTopicOptions();
  const subscribe = useSubscribeToTopic(queue.name, queue.arn);
  const [topic, setTopic] = useState<SelectProps.Option | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  // SNS only delivers from a FIFO topic to a FIFO queue, and from a Standard topic to a Standard one
  const options: SelectProps.Option[] = (topics.data ?? [])
    .filter((option) => option.type === queue.type)
    .map((option) => ({ value: option.arn, label: option.name, description: option.arn }));
  const topicError = isSubmitted && !topic ? 'Choose a topic.' : undefined;
  const backPath = sqsPaths.queueTab(queue.name, 'sns-subscriptions');

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    const topicArn = topic?.value;
    if (!topicArn) return;
    subscribe.mutate(topicArn, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Queue ${queue.name} was subscribed to the topic ${topic.label ?? topicArn}.`,
        });
        navigate(backPath);
      },
      onError: (error) => reportError(error, 'Failed to subscribe to the topic'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Subscribe to Amazon SNS topic</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={subscribe.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <SpaceBetween size="l">
          {topics.error && (
            <ResourceErrorAlert
              error={topics.error}
              resourceLabel="topics"
              onRetry={() => void topics.refetch()}
            />
          )}
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Amazon SNS topic" />}>
                Specify an Amazon SNS topic available for this queue
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField
                label="Amazon SNS topic"
                description={
                  queue.type === 'FIFO'
                    ? 'A FIFO queue can subscribe only to FIFO topics.'
                    : 'A standard queue can subscribe only to standard topics.'
                }
                errorText={topicError}
              >
                <div className="sqs-field-with-refresh">
                  <Select
                    selectedOption={topic}
                    options={options}
                    placeholder="Choose a topic"
                    filteringType="auto"
                    statusType={topics.isFetching ? 'loading' : 'finished'}
                    loadingText="Loading topics"
                    empty="No topics"
                    ariaLabel="Amazon SNS topic"
                    onChange={({ detail }) => setTopic(detail.selectedOption)}
                  />
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh topics"
                    formAction="none"
                    loading={topics.isFetching}
                    onClick={() => void topics.refetch()}
                  />
                </div>
              </FormField>
              <Alert type="info">
                Amazon SQS adds a statement to the access policy of queue {queue.name} that lets the
                topic send messages to it. Without it, the topic drops the messages.
              </Alert>
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Subscribes the queue to a topic. Built without a capture. */
export function SubscribeToTopicPage() {
  const { name: queueName = '' } = useParams();
  const { data: queue, error, isPending, refetch } = useQueue(queueName);

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="queue" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading queue" />;
  return <SubscribeForm queue={queue} />;
}
