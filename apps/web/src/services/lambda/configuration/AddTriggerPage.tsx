import Autosuggest from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { SERVICE_ICONS, serviceIconUrl } from '../../../components/service-icons';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { getJsonErrorText } from '../../../utils/json';
import { FunctionPageState } from '../components/FunctionPageState';
import { queueNameFromArn } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { useCreateEventSourceMapping, useFunction, useQueueOptions } from '../lambda-queries';
import type { CreateEventSourceMappingInput, FunctionDetail } from '../lambda-types';
import { validatePollerFields, type PollerFields } from './trigger-form';
import './configuration.css';

const SQS_SOURCE = 'sqs';
const MAX_FILTERS = 5;
const SQS_ARN_PREFIX = 'arn:aws:sqs:';
// Only the sources the emulator implements; the console lists about 70
const SOURCE_OPTIONS: SelectProps.OptionGroup[] = [
  {
    label: 'Batch/bulk data processing',
    options: [
      {
        value: SQS_SOURCE,
        label: 'SQS',
        iconUrl: serviceIconUrl(SERVICE_ICONS.sqs),
        iconAlt: '',
        tags: ['aws', 'event-source-mapping', 'polling', 'queue'],
      },
    ],
  },
];

function OptionalLabel({ text }: { text: string }) {
  return (
    <span>
      {text} - <i>optional</i>
    </span>
  );
}

function AddTriggerForm({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName } = functionDetail;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createMapping = useCreateEventSourceMapping(functionName);
  const queues = useQueueOptions();
  const [source, setSource] = useState<SelectProps.Option | null>(null);
  const [queueArn, setQueueArn] = useState('');
  const [isActive, setIsActive] = useState(false);
  const [fields, setFields] = useState<PollerFields>({
    batchSize: '10',
    batchWindow: '0',
    maximumConcurrency: '',
  });
  const [reportFailures, setReportFailures] = useState(false);
  const [filters, setFilters] = useState<string[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const { errors, values } = validatePollerFields(fields);
  const shownErrors = isSubmitted ? errors : {};
  const queueError =
    isSubmitted && !queueArn.startsWith(SQS_ARN_PREFIX)
      ? 'Enter the ARN of an SQS queue.'
      : undefined;
  const filterErrors = filters.map((filter) =>
    isSubmitted ? getJsonErrorText(filter) : undefined,
  );
  const backPath = lambdaPaths.function(functionName, 'configure', 'triggers');
  const setField = (key: keyof PollerFields) => (value: string) =>
    setFields((current) => ({ ...current, [key]: value }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    const hasFilterErrors = filters.some((filter) => getJsonErrorText(filter) !== undefined);
    if (!values || !queueArn.startsWith(SQS_ARN_PREFIX) || hasFilterErrors) return;
    const input: CreateEventSourceMappingInput = {
      eventSourceArn: queueArn,
      enabled: isActive,
      batchSize: values.batchSize,
      maximumBatchingWindowInSeconds: values.maximumBatchingWindowInSeconds,
      maximumConcurrency: values.maximumConcurrency ?? undefined,
      reportBatchItemFailures: reportFailures,
      filterPatterns: filters.length > 0 ? filters : undefined,
    };
    const queueName = queueNameFromArn(queueArn);
    createMapping.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `The trigger ${queueName} was successfully added to function ${functionName}.${
            isActive ? '' : ' The trigger is in a disabled state.'
          }`,
        });
        navigate(backPath);
      },
      onError: (error) => reportError(error, `Failed to add the trigger ${queueName}`),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Add trigger</Header>}
        actions={
          <FormActions
            submitLabel="Add"
            isSubmitting={createMapping.isPending}
            isSubmitDisabled={source === null}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <Container
          header={
            <Header variant="h2" info={<InfoLink topic="Trigger configuration" />}>
              Trigger configuration
            </Header>
          }
        >
          <SpaceBetween size="l">
            <Select
              selectedOption={source}
              options={SOURCE_OPTIONS}
              placeholder="Select a source"
              filteringType="auto"
              filteringPlaceholder="Search trigger sources"
              triggerVariant="option"
              ariaLabel="Trigger source"
              onChange={({ detail }) => setSource(detail.selectedOption)}
            />
            {source?.value === SQS_SOURCE && (
              <SpaceBetween size="l">
                <FormField
                  label="SQS queue"
                  description="Choose or enter the ARN of an SQS queue."
                  errorText={queueError}
                >
                  <div className="lambda-unit-input lambda-wide-input">
                    <Autosuggest
                      value={queueArn}
                      options={(queues.data ?? []).map((queue) => ({
                        value: queue.arn,
                        label: queue.arn,
                      }))}
                      enteredTextLabel={(value) => `Use: "${value}"`}
                      statusType={queues.isFetching ? 'loading' : 'finished'}
                      loadingText="Loading queues"
                      empty="No queues"
                      ariaLabel="SQS queue"
                      onChange={({ detail }) => setQueueArn(detail.value.trim())}
                    />
                    <Button
                      iconName="refresh"
                      ariaLabel="Refresh queues"
                      formAction="none"
                      loading={queues.isFetching}
                      onClick={() => void queues.refetch()}
                    />
                  </div>
                </FormField>
                <hr className="lambda-divider" />
                <Header variant="h2">Event poller configuration</Header>
                <Checkbox
                  checked={isActive}
                  description="Select to activate the trigger now. Keep unchecked to create the trigger in a deactivated state for testing (recommended)."
                  onChange={({ detail }) => setIsActive(detail.checked)}
                >
                  Activate trigger
                </Checkbox>
                <FormField
                  label={<OptionalLabel text="Batch size" />}
                  description="The maximum number of records in each batch to send to the function."
                  constraintText="The maximum is 10,000 for standard queues and 10 for FIFO queues."
                  errorText={shownErrors.batchSize}
                >
                  <div className="lambda-narrow-input">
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
                  description="The maximum amount of time to gather records before invoking the function, in seconds."
                  constraintText="When the batch size is greater than 10, set the batch window to at least 1 second."
                  errorText={shownErrors.batchWindow}
                >
                  <div className="lambda-narrow-input">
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
                  description="The maximum number of concurrent function instances that the SQS event source can invoke."
                  constraintText="Specify a value between 2 and 1000. To deactivate, leave the box empty."
                  errorText={shownErrors.maximumConcurrency}
                >
                  <div className="lambda-narrow-input">
                    <Input
                      type="number"
                      value={fields.maximumConcurrency}
                      ariaLabel="Maximum concurrency"
                      onChange={({ detail }) => setField('maximumConcurrency')(detail.value)}
                    />
                  </div>
                </FormField>
                <FormField
                  label={<OptionalLabel text="Report batch item failures" />}
                  description="Allow your function to return a partial successful response for a batch of records."
                >
                  <Checkbox
                    checked={reportFailures}
                    ariaLabel="Report batch item failures"
                    onChange={({ detail }) => setReportFailures(detail.checked)}
                  />
                </FormField>
                <FormField
                  label={<OptionalLabel text="Filter criteria" />}
                  description="Define the filtering criteria to determine whether or not to process an event. Each filter must be in a valid JSON format in filter rule syntax."
                  constraintText="During trigger creation, Lambda translates your filter(s) into a single JSON structure containing all your filtering criteria."
                  stretch
                >
                  <SpaceBetween size="s">
                    {filters.map((filter, index) => (
                      <FormField key={index} errorText={filterErrors[index]} stretch>
                        <div className="lambda-unit-input lambda-wide-input">
                          <Textarea
                            value={filter}
                            rows={2}
                            placeholder='{ "body": { "type": ["order"] } }'
                            ariaLabel={`Filter ${index + 1}`}
                            onChange={({ detail }) =>
                              setFilters((current) =>
                                current.map((item, itemIndex) =>
                                  itemIndex === index ? detail.value : item,
                                ),
                              )
                            }
                          />
                          <Button
                            formAction="none"
                            onClick={() =>
                              setFilters((current) =>
                                current.filter((_item, itemIndex) => itemIndex !== index),
                              )
                            }
                          >
                            Remove
                          </Button>
                        </div>
                      </FormField>
                    ))}
                    <Button
                      formAction="none"
                      disabled={filters.length >= MAX_FILTERS}
                      onClick={() => setFilters((current) => [...current, ''])}
                    >
                      Add
                    </Button>
                  </SpaceBetween>
                </FormField>
                <Box variant="p">
                  In order to read from the SQS trigger, your execution role must have proper
                  permissions.
                </Box>
              </SpaceBetween>
            )}
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

export function AddTriggerPage() {
  const { name: functionName = '' } = useParams();
  const query = useFunction(functionName);
  return (
    <FunctionPageState functionName={functionName} query={query}>
      {(functionDetail) => <AddTriggerForm functionDetail={functionDetail} />}
    </FunctionPageState>
  );
}
