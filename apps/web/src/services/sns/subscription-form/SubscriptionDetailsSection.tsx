import Alert from '@cloudscape-design/components/alert';
import Autosuggest from '@cloudscape-design/components/autosuggest';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { QueueSummary } from '../../../api/types';
import { InfoLink } from '../../../components/InfoLink';
import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { StreamField } from '../../../components/StreamField';
import type { SubscriptionProtocol, TopicSummary } from '../sns-types';
import {
  ENDPOINT_FIELDS,
  needsConfirmation,
  protocolLabel,
  protocolOptionsFor,
  supportsRawMessageDelivery,
  type SubscriptionFormErrors,
  type SubscriptionFormMode,
  type SubscriptionFormValues,
} from './subscription-form-model';

interface SubscriptionDetailsSectionProps {
  mode: SubscriptionFormMode;
  values: SubscriptionFormValues;
  errors: SubscriptionFormErrors;
  topics: TopicSummary[];
  queues: QueueSummary[];
  onChange: (changes: Partial<SubscriptionFormValues>) => void;
}

function formatEnteredText(value: string): string {
  return `Use: "${value}"`;
}

function EndpointField({
  values,
  errors,
  queues,
  onChange,
}: Pick<SubscriptionDetailsSectionProps, 'values' | 'errors' | 'queues' | 'onChange'>) {
  if (values.protocol === null) {
    return null;
  }
  const field = ENDPOINT_FIELDS[values.protocol];

  if (values.protocol === 'lambda') {
    return (
      <LambdaFunctionField
        label="Endpoint"
        description={field.description}
        ariaLabel="Endpoint"
        placeholder={field.placeholder}
        valueAs="arn"
        value={values.endpoint}
        errorText={errors.endpoint}
        onChange={(endpoint) => onChange({ endpoint })}
      />
    );
  }

  if (values.protocol === 'firehose') {
    return (
      <StreamField
        service="firehose"
        label="Endpoint"
        description={field.description}
        value={values.endpoint}
        errorText={errors.endpoint}
        onChange={(endpoint) => onChange({ endpoint })}
      />
    );
  }

  return (
    <FormField label="Endpoint" description={field.description} errorText={errors.endpoint}>
      {values.protocol === 'sqs' ? (
        <Autosuggest
          ariaLabel="Endpoint"
          value={values.endpoint}
          placeholder={field.placeholder}
          options={queues.map((queue) => ({ value: queue.arn, description: queue.type }))}
          i18nStrings={{ enteredTextLabel: formatEnteredText }}
          empty="No queues found"
          onChange={({ detail }) => onChange({ endpoint: detail.value })}
        />
      ) : (
        <Input
          ariaLabel="Endpoint"
          value={values.endpoint}
          placeholder={field.placeholder}
          onChange={({ detail }) => onChange({ endpoint: detail.value })}
        />
      )}
    </FormField>
  );
}

function ReadOnlyDetails({ values }: { values: SubscriptionFormValues }) {
  return (
    <KeyValuePairs
      columns={3}
      items={[
        { label: 'Topic ARN', value: values.topicArn },
        { label: 'Protocol', value: protocolLabel(values.protocol ?? '') },
        { label: 'Endpoint', value: values.endpoint },
      ]}
    />
  );
}

export function SubscriptionDetailsSection({
  mode,
  values,
  errors,
  topics,
  queues,
  onChange,
}: SubscriptionDetailsSectionProps) {
  const protocolOptions = protocolOptionsFor(values.topicArn);
  const selectedProtocol = protocolOptions.find((option) => option.value === values.protocol);

  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <SpaceBetween size="l">
        {mode === 'edit' ? (
          <ReadOnlyDetails values={values} />
        ) : (
          // Its own SpaceBetween: a fragment counts as one child of the surrounding one
          <SpaceBetween size="l">
            <FormField label="Topic ARN" errorText={errors.topicArn}>
              <Autosuggest
                ariaLabel="Enter topic"
                value={values.topicArn}
                placeholder="MyTopic"
                options={topics.map((topic) => ({ value: topic.arn }))}
                i18nStrings={{ enteredTextLabel: formatEnteredText }}
                clearAriaLabel="Clear topic"
                empty="No topics found"
                onChange={({ detail }) => onChange({ topicArn: detail.value })}
              />
            </FormField>
            <FormField
              label="Protocol"
              description="The type of endpoint to subscribe"
              errorText={errors.protocol}
            >
              <Select
                ariaLabel="Protocol"
                placeholder="Select protocol"
                selectedOption={selectedProtocol ?? null}
                options={protocolOptions}
                onChange={({ detail }) =>
                  onChange({
                    protocol: detail.selectedOption.value as SubscriptionProtocol,
                    endpoint: '',
                  })
                }
              />
            </FormField>
            <EndpointField values={values} errors={errors} queues={queues} onChange={onChange} />
            {values.protocol === 'sqs' && (
              <Checkbox
                checked={values.allowQueueAccess}
                description="Adds a statement to the queue's access policy that lets sns.amazonaws.com call sqs:SendMessage for this topic."
                onChange={({ detail }) => onChange({ allowQueueAccess: detail.checked })}
              >
                Allow this topic to send messages to the queue
              </Checkbox>
            )}
            {values.protocol === 'lambda' && (
              <Checkbox
                checked={values.allowFunctionInvoke}
                description="Adds a statement to the function's resource-based policy that lets sns.amazonaws.com call lambda:InvokeFunction for this topic."
                onChange={({ detail }) => onChange({ allowFunctionInvoke: detail.checked })}
              >
                Allow this topic to invoke the function
              </Checkbox>
            )}
            {values.protocol === 'firehose' && (
              <FormField
                label="Subscription role ARN"
                description="An IAM role that allows Amazon SNS to write to the delivery stream."
                errorText={errors.subscriptionRoleArn}
              >
                <Input
                  ariaLabel="Subscription role ARN"
                  value={values.subscriptionRoleArn}
                  placeholder="arn:aws:iam::000000000000:role/MyRole"
                  onChange={({ detail }) => onChange({ subscriptionRoleArn: detail.value })}
                />
              </FormField>
            )}
          </SpaceBetween>
        )}
        {mode === 'create' && needsConfirmation(values.protocol) && (
          <Alert type="info" action={<InfoLink topic="Subscription confirmation" />}>
            After your subscription is created, you must confirm it.
          </Alert>
        )}
        {mode === 'create' && values.protocol === 'sqs' && !values.allowQueueAccess && (
          <Alert type="info">
            Amazon SNS delivers to this queue only if the queue&apos;s access policy allows the
            topic to send messages: the sns.amazonaws.com service principal needs sqs:SendMessage
            for this topic. Otherwise messages are not delivered.
          </Alert>
        )}
        {mode === 'create' && values.protocol === 'lambda' && !values.allowFunctionInvoke && (
          <Alert type="info">
            Amazon SNS delivers to this function only if the function&apos;s resource-based policy
            allows the topic to invoke it: the sns.amazonaws.com service principal needs
            lambda:InvokeFunction for this topic. Otherwise messages are not delivered.
          </Alert>
        )}
        {supportsRawMessageDelivery(values.protocol) && (
          <Checkbox
            checked={values.rawMessageDelivery}
            onChange={({ detail }) => onChange({ rawMessageDelivery: detail.checked })}
          >
            Enable raw message delivery
          </Checkbox>
        )}
      </SpaceBetween>
    </Container>
  );
}
