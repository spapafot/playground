import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useId, useState } from 'react';
import { useParams } from 'react-router-dom';

import { changedFields } from '../../../utils/changed-fields';
import { EditFunctionForm } from '../components/EditFunctionForm';
import { FormQueryState } from '../components/QueryState';
import { ResourceArnField } from '../components/ResourceArnField';
import '../configuration/configuration.css';
import { lambdaPaths } from '../lambda-paths';
import { qualifiedFunctionName, useQualifierParam } from '../qualifier-param';
import {
  useAsyncInvocation,
  useUpdateAsyncInvocation,
  type AsyncInvocation,
  type AsyncInvocationInput,
} from './async-invocation-api';
import { parseEventAge, toEventAgeFields, type EventAgeFields } from './event-age';

const RETRY_OPTIONS: SelectProps.Option[] = ['0', '1', '2'].map((value) => ({ value }));
type DeadLetterService = 'none' | 'queues' | 'topics';
const DEAD_LETTER_OPTIONS: (SelectProps.Option & { value: DeadLetterService })[] = [
  { value: 'none', label: 'None' },
  { value: 'topics', label: 'Amazon SNS' },
  { value: 'queues', label: 'Amazon SQS' },
];
const DEAD_LETTER_ARN_PREFIX = { queues: 'arn:aws:sqs:', topics: 'arn:aws:sns:' };
const AGE_PARTS: { key: keyof EventAgeFields; unit: string }[] = [
  { key: 'hours', unit: 'h' },
  { key: 'minutes', unit: 'min' },
  { key: 'seconds', unit: 'sec' },
];

function deadLetterServiceOf(arn: string | null): DeadLetterService {
  if (arn === null) return 'none';
  return arn.startsWith(DEAD_LETTER_ARN_PREFIX.topics) ? 'topics' : 'queues';
}

function AsyncInvocationForm({
  functionName,
  qualifier,
  settings,
}: {
  functionName: string;
  /** A published version keeps the dead-letter queue it was published with. */
  qualifier: string | undefined;
  settings: AsyncInvocation;
}) {
  const mutation = useUpdateAsyncInvocation(functionName, qualifier);
  const [age, setAge] = useState(toEventAgeFields(settings.maximumEventAgeInSeconds));
  const ageId = useId();
  const [retries, setRetries] = useState(String(settings.maximumRetryAttempts));
  const [deadLetterService, setDeadLetterService] = useState(
    deadLetterServiceOf(settings.deadLetterArn),
  );
  const [deadLetterArn, setDeadLetterArn] = useState(settings.deadLetterArn ?? '');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const maximumEventAgeInSeconds = parseEventAge(age);
  const isDeadLetterValid =
    deadLetterService === 'none' ||
    deadLetterArn.startsWith(DEAD_LETTER_ARN_PREFIX[deadLetterService]);

  function getInput(): AsyncInvocationInput | undefined {
    setIsSubmitted(true);
    if (maximumEventAgeInSeconds === null || !isDeadLetterValid) return undefined;
    return changedFields<Required<AsyncInvocationInput>>(settings, {
      maximumEventAgeInSeconds,
      maximumRetryAttempts: Number(retries),
      deadLetterArn: deadLetterService === 'none' ? null : deadLetterArn,
    });
  }

  return (
    <EditFunctionForm
      functionName={functionName}
      title="Edit asynchronous configuration"
      backPath={lambdaPaths.configuration(functionName, 'asyncInvoke', qualifier)}
      successMessage={`Successfully updated the function ${qualifiedFunctionName(functionName, qualifier)}.`}
      mutation={mutation}
      getInput={getInput}
    >
      <Container header={<Header variant="h2">Asynchronous invocation</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Maximum age of event"
            description="The maximum amount of time to keep unprocessed events in the queue."
            errorText={
              isSubmitted && maximumEventAgeInSeconds === null
                ? 'Enter a time between 1 minute and 6 hours.'
                : undefined
            }
          >
            <div className="lambda-timeout-inputs">
              {AGE_PARTS.map(({ key, unit }, index) => (
                <div key={key} className="lambda-unit-input">
                  <Input
                    // The first part keeps the ID of the form field, which its label points at
                    controlId={index === 0 ? undefined : `${ageId}-${key}`}
                    type="number"
                    value={age[key]}
                    ariaLabel={`Maximum age of event, ${key}`}
                    onChange={({ detail }) =>
                      setAge((current) => ({ ...current, [key]: detail.value }))
                    }
                  />
                  <span>{unit}</span>
                </div>
              ))}
            </div>
          </FormField>
          <FormField
            label="Retry attempts"
            description="The maximum number of times to retry when the function returns an error."
          >
            <Select
              selectedOption={{ value: retries }}
              options={RETRY_OPTIONS}
              ariaLabel="Retry attempts"
              onChange={({ detail }) => setRetries(detail.selectedOption.value ?? retries)}
            />
          </FormField>
          {qualifier === undefined && (
            <FormField
              label="Dead-letter queue service"
              description="Choose the AWS service to send the event payload to after the maximum number of retries."
            >
              <Select
                selectedOption={
                  DEAD_LETTER_OPTIONS.find(({ value }) => value === deadLetterService) ?? null
                }
                options={DEAD_LETTER_OPTIONS}
                ariaLabel="Dead-letter queue service"
                onChange={({ detail }) => {
                  setDeadLetterService(detail.selectedOption.value as DeadLetterService);
                  setDeadLetterArn('');
                }}
              />
            </FormField>
          )}
          {qualifier === undefined && deadLetterService !== 'none' && (
            <ResourceArnField
              type={deadLetterService}
              label={deadLetterService === 'queues' ? 'Queue' : 'Topic'}
              description="Your execution role must have permission to send to it."
              value={deadLetterArn}
              onChange={setDeadLetterArn}
              errorText={
                isSubmitted && !isDeadLetterValid
                  ? `Enter the ARN of ${deadLetterService === 'queues' ? 'an SQS queue' : 'an SNS topic'}.`
                  : undefined
              }
            />
          )}
        </SpaceBetween>
      </Container>
    </EditFunctionForm>
  );
}

export function EditAsyncInvocationPage() {
  const { name: functionName = '' } = useParams();
  const qualifier = useQualifierParam();
  const query = useAsyncInvocation(functionName, qualifier);
  return (
    <FormQueryState query={query} resourceLabel="asynchronous invocation settings">
      {(settings) => (
        <AsyncInvocationForm
          functionName={functionName}
          qualifier={qualifier}
          settings={settings}
        />
      )}
    </FormQueryState>
  );
}
