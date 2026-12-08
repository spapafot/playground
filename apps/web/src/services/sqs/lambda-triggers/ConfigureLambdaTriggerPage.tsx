import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { useQueue } from '../../../api/queries';
import type { QueueDetail } from '../../../api/types';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { functionNameFromArn } from '../../lambda/lambda-format';
import { lambdaPaths } from '../../lambda/lambda-paths';
import {
  validatePollerFields,
  type PollerErrors,
  type PollerFields,
} from '../../lambda/configuration/trigger-form';
import { useCreateLambdaTrigger } from '../queue-integrations-queries';
import { sqsPaths } from '../sqs-paths';
import '../sqs-forms.css';

const MAX_FIFO_BATCH_SIZE = 10;
const DEFAULT_POLLER_FIELDS: PollerFields = {
  batchSize: '10',
  batchWindow: '0',
  maximumConcurrency: '',
};
// Lambda refuses the mapping until the execution role can read and delete the queue's messages
const MISSING_ROLE_PERMISSION_PATTERN = /does not have permissions to call/i;
const REQUIRED_QUEUE_ACTIONS = 'sqs:ReceiveMessage, sqs:DeleteMessage and sqs:GetQueueAttributes';

function OptionalLabel({ text }: { text: string }) {
  return (
    <span>
      {text} - <i>optional</i>
    </span>
  );
}

/** A function name, or the name inside a function ARN, for the Lambda path. */
function functionNameOf(value: string): string {
  return value.startsWith('arn:') ? functionNameFromArn(value) : value;
}

function validateTriggerFields(
  queue: QueueDetail,
  fields: PollerFields,
): ReturnType<typeof validatePollerFields> {
  const result = validatePollerFields(fields);
  const isFifoBatchTooLarge =
    queue.type === 'FIFO' &&
    result.values !== null &&
    result.values.batchSize > MAX_FIFO_BATCH_SIZE;
  if (!isFifoBatchTooLarge) return result;
  const errors: PollerErrors = {
    ...result.errors,
    batchSize: `Enter a batch size between 1 and ${MAX_FIFO_BATCH_SIZE} for a FIFO queue.`,
  };
  return { errors, values: null };
}

function RolePermissionAlert({ error, functionName }: { error: ApiError; functionName: string }) {
  return (
    <Alert type="error" header="The function's execution role can't read this queue">
      <SpaceBetween size="xs">
        <span>{error.message}</span>
        <span>
          Allow {REQUIRED_QUEUE_ACTIONS} on this queue in the execution role, then try again. The
          role is on the function&apos;s{' '}
          <RouterLink href={lambdaPaths.function(functionName, 'configure', 'permissions')}>
            Permissions
          </RouterLink>{' '}
          page.
        </span>
      </SpaceBetween>
    </Alert>
  );
}

function ConfigureTriggerForm({ queue }: { queue: QueueDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createTrigger = useCreateLambdaTrigger(queue.name);
  const [functionValue, setFunctionValue] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [fields, setFields] = useState<PollerFields>(DEFAULT_POLLER_FIELDS);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [roleError, setRoleError] = useState<{ error: ApiError; functionName: string } | null>(
    null,
  );
  const { errors, values } = validateTriggerFields(queue, fields);
  const shownErrors = isSubmitted ? errors : {};
  const functionName = functionNameOf(functionValue.trim());
  const functionError = isSubmitted && functionName === '' ? 'Choose a function.' : undefined;
  const backPath = sqsPaths.queueTab(queue.name, 'lambda-triggers');
  const setField = (key: keyof PollerFields) => (value: string) =>
    setFields((current) => ({ ...current, [key]: value }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (!values || functionName === '') return;
    setRoleError(null);
    const input = {
      eventSourceArn: queue.arn,
      enabled: isActive,
      batchSize: values.batchSize,
      maximumBatchingWindowInSeconds: values.maximumBatchingWindowInSeconds,
      maximumConcurrency: values.maximumConcurrency ?? undefined,
    };
    createTrigger.mutate(
      { functionName, input },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Lambda function ${functionName} was configured to process messages from queue ${queue.name}.`,
          });
          navigate(backPath);
        },
        onError: (error) => {
          if (MISSING_ROLE_PERMISSION_PATTERN.test(error.message)) {
            setRoleError({ error, functionName });
            return;
          }
          reportError(error, 'Failed to configure the Lambda function trigger');
        },
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description={`Choose a Lambda function to process the messages in queue ${queue.name}.`}
          >
            Configure Lambda function trigger
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={createTrigger.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <SpaceBetween size="l">
          {roleError && (
            <RolePermissionAlert error={roleError.error} functionName={roleError.functionName} />
          )}
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Lambda function" />}>
                Lambda function
              </Header>
            }
          >
            <LambdaFunctionField
              value={functionValue}
              valueAs="name"
              description={`The function's execution role must allow ${REQUIRED_QUEUE_ACTIONS} on this queue.`}
              placeholder="Choose a function"
              errorText={functionError}
              onChange={setFunctionValue}
            />
          </Container>
          <Container header={<Header variant="h2">Event poller configuration</Header>}>
            <SpaceBetween size="l">
              <Checkbox
                checked={isActive}
                description="Clear to create the trigger in a deactivated state."
                onChange={({ detail }) => setIsActive(detail.checked)}
              >
                Activate trigger
              </Checkbox>
              <FormField
                label={<OptionalLabel text="Batch size" />}
                description="The maximum number of messages in each batch to send to the function."
                constraintText="The maximum is 10,000 for standard queues and 10 for FIFO queues."
                errorText={shownErrors.batchSize}
              >
                <div className="sqs-narrow-input">
                  <Input
                    type="number"
                    value={fields.batchSize}
                    ariaLabel="Batch size"
                    onChange={({ detail }) => setField('batchSize')(detail.value)}
                  />
                </div>
              </FormField>
              <FormField
                label={<OptionalLabel text="Batch window" />}
                description="The maximum amount of time to gather messages before invoking the function, in seconds."
                constraintText="When the batch size is greater than 10, set the batch window to at least 1 second."
                errorText={shownErrors.batchWindow}
              >
                <div className="sqs-narrow-input">
                  <Input
                    type="number"
                    value={fields.batchWindow}
                    ariaLabel="Batch window"
                    onChange={({ detail }) => setField('batchWindow')(detail.value)}
                  />
                </div>
              </FormField>
              <FormField
                label={<OptionalLabel text="Maximum concurrency" />}
                description="The maximum number of concurrent function instances that the queue can invoke."
                constraintText="Specify a value between 2 and 1000. To deactivate, leave the box empty."
                errorText={shownErrors.maximumConcurrency}
              >
                <div className="sqs-narrow-input">
                  <Input
                    type="number"
                    value={fields.maximumConcurrency}
                    ariaLabel="Maximum concurrency"
                    onChange={({ detail }) => setField('maximumConcurrency')(detail.value)}
                  />
                </div>
              </FormField>
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Adds an event source mapping from this queue to a function. Built without a capture. */
export function ConfigureLambdaTriggerPage() {
  const { name: queueName = '' } = useParams();
  const { data: queue, error, isPending, refetch } = useQueue(queueName);

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="queue" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading queue" />;
  return <ConfigureTriggerForm queue={queue} />;
}
