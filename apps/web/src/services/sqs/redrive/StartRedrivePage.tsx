import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useQueue, useQueues } from '../../../api/queries';
import type { QueueDetail } from '../../../api/types';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { sqsPaths } from '../sqs-paths';
import { useDeadLetterSources, useStartRedrive } from './redrive-queries';

const MIN_VELOCITY = 1;
const MAX_VELOCITY = 500;
const VELOCITY_ERROR = `Enter a whole number between ${MIN_VELOCITY} and ${MAX_VELOCITY}.`;

type Destination = 'source' | 'custom';
type Velocity = 'optimized' | 'custom';

function isValidVelocity(text: string): boolean {
  const velocity = Number(text);
  return (
    text.trim() !== '' &&
    Number.isInteger(velocity) &&
    velocity >= MIN_VELOCITY &&
    velocity <= MAX_VELOCITY
  );
}

function StartRedriveForm({ queue }: { queue: QueueDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const queues = useQueues();
  const sources = useDeadLetterSources(queue.name);
  const startRedrive = useStartRedrive(queue.name);
  const [destination, setDestination] = useState<Destination>('source');
  const [destinationArn, setDestinationArn] = useState('');
  const [velocity, setVelocity] = useState<Velocity>('optimized');
  const [maxVelocity, setMaxVelocity] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);

  const isCustomDestination = destination === 'custom';
  const isCustomVelocity = velocity === 'custom';
  const destinationError =
    isCustomDestination && !destinationArn ? 'Choose a destination queue.' : undefined;
  const velocityError =
    isCustomVelocity && !isValidVelocity(maxVelocity) ? VELOCITY_ERROR : undefined;
  const queueOptions = (queues.data ?? [])
    .filter((candidate) => candidate.type === queue.type && candidate.arn !== queue.arn)
    .map((candidate) => ({
      value: candidate.arn,
      label: candidate.name,
      description: candidate.arn,
    }));
  const sourceNames = sources.data ?? [];
  const hasNoSources = sources.isSuccess && sourceNames.length === 0;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (destinationError || velocityError) return;
    startRedrive.mutate(
      {
        destinationArn: isCustomDestination ? destinationArn : undefined,
        maxMessagesPerSecond: isCustomVelocity ? Number(maxVelocity) : undefined,
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Started the redrive from queue ${queue.name}.` });
          navigate(sqsPaths.queueTab(queue.name, 'redrive-tasks'));
        },
        onError: (error) => reportError(error, 'Failed to start the redrive'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description={`Move the messages of queue ${queue.name} to other queues. Messages available: ${queue.messagesAvailable}.`}
          >
            Dead-letter queue redrive
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Redrive messages"
            isSubmitting={startRedrive.isPending}
            isSubmitDisabled={hasNoSources}
            onCancel={() => navigate(sqsPaths.queue(queue.name))}
          />
        }
      >
        <SpaceBetween size="l">
          {hasNoSources && (
            <Alert type="warning" header="This queue is not a dead-letter queue">
              No queue sends its undeliverable messages to {queue.name}. Set it as the dead-letter
              queue of another queue first.
            </Alert>
          )}
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Redrive configuration" />}>
                Redrive configuration
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField label="Message destination" stretch>
                <RadioGroup
                  ariaLabel="Message destination"
                  value={destination}
                  items={[
                    {
                      value: 'source',
                      label: 'Redrive to source queue(s)',
                      description:
                        sourceNames.length > 0
                          ? `Messages go back to the queue they came from: ${sourceNames.join(', ')}.`
                          : 'Messages go back to the queue they came from.',
                    },
                    {
                      value: 'custom',
                      label: 'Redrive to custom destination',
                      description: 'All messages go to one queue that you choose.',
                    },
                  ]}
                  onChange={({ detail }) => setDestination(detail.value as Destination)}
                />
              </FormField>
              {isCustomDestination && (
                <FormField
                  label="Destination queue"
                  description={`A ${queue.type} queue in this account.`}
                  errorText={isSubmitted ? destinationError : undefined}
                >
                  <Select
                    placeholder="Choose a queue"
                    empty={`No other ${queue.type} queues`}
                    filteringType="auto"
                    statusType={queues.isPending ? 'loading' : 'finished'}
                    loadingText="Loading queues"
                    options={queueOptions}
                    selectedOption={
                      queueOptions.find((option) => option.value === destinationArn) ?? null
                    }
                    onChange={({ detail }) => setDestinationArn(detail.selectedOption.value ?? '')}
                  />
                </FormField>
              )}
              <FormField label="Velocity control settings" stretch>
                <RadioGroup
                  ariaLabel="Velocity control settings"
                  value={velocity}
                  items={[
                    {
                      value: 'optimized',
                      label: 'System optimized',
                      description: 'Moves the messages as fast as possible.',
                    },
                    {
                      value: 'custom',
                      label: 'Custom max velocity',
                      description: 'Moves at most the number of messages per second that you set.',
                    },
                  ]}
                  onChange={({ detail }) => setVelocity(detail.value as Velocity)}
                />
              </FormField>
              {isCustomVelocity && (
                <FormField
                  label="Messages per second"
                  constraintText={`Between ${MIN_VELOCITY} and ${MAX_VELOCITY}.`}
                  errorText={isSubmitted ? velocityError : undefined}
                >
                  <Input
                    type="number"
                    inputMode="numeric"
                    value={maxVelocity}
                    onChange={({ detail }) => setMaxVelocity(detail.value)}
                  />
                </FormField>
              )}
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Moves the messages of a dead-letter queue to other queues. Built without a capture. */
export function StartRedrivePage() {
  const { name: queueName = '' } = useParams();
  const { data: queue, error, isPending, refetch } = useQueue(queueName);

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="queue" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading queue" />;
  return <StartRedriveForm queue={queue} />;
}
