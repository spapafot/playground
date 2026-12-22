import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { OptionalLabel } from '../OptionalLabel';
import type { PollerSource } from '../poller-form';

const SECRET_ARN_PREFIX = 'arn:aws:secretsmanager:';

/** What names the records inside an MSK cluster or an MQ broker. */
export interface SourceNames {
  topic: string;
  consumerGroupId: string;
  queue: string;
  virtualHost: string;
  credentialsSecretArn: string;
}

export const EMPTY_SOURCE_NAMES: SourceNames = {
  topic: '',
  consumerGroupId: '',
  queue: '',
  virtualHost: '',
  credentialsSecretArn: '',
};

type SourceNameErrors = Partial<Record<keyof SourceNames, string>>;

export function validateSourceNames(source: PollerSource, names: SourceNames): SourceNameErrors {
  const errors: SourceNameErrors = {};
  if (source === 'kafka' && !names.topic) errors.topic = 'Enter a topic name.';
  if (source === 'mq' && !names.queue) errors.queue = 'Enter a queue name.';
  if (source === 'mq' && !names.credentialsSecretArn.startsWith(SECRET_ARN_PREFIX)) {
    errors.credentialsSecretArn = 'Enter the ARN of a Secrets Manager secret.';
  }
  return errors;
}

/** Only the names that were entered; the fields of the other sources stay empty. */
export function toSourceNameInput(names: SourceNames): Partial<SourceNames> {
  return Object.fromEntries(Object.entries(names).filter(([, value]) => value));
}

interface NameField {
  field: keyof SourceNames;
  label: string;
  description: string;
  isOptional?: boolean;
}

const NAME_FIELDS: Partial<Record<PollerSource, NameField[]>> = {
  kafka: [
    { field: 'topic', label: 'Topic name', description: 'The Kafka topic to read.' },
    {
      field: 'consumerGroupId',
      label: 'Consumer group ID',
      description: 'The ID of a Kafka consumer group to join. Leave the box empty for a new one.',
      isOptional: true,
    },
  ],
  mq: [
    {
      field: 'queue',
      label: 'Queue name',
      description: 'The queue to read. It must exist on the broker.',
    },
    {
      field: 'virtualHost',
      label: 'Virtual host',
      description: 'The virtual host of the queue. Leave the box empty for the default one.',
      isOptional: true,
    },
    {
      field: 'credentialsSecretArn',
      label: 'Source access secret ARN',
      description: 'The Secrets Manager secret with the "username" and "password" of the broker.',
    },
  ],
};

interface SourceNameFieldsProps {
  source: PollerSource;
  names: SourceNames;
  errors: SourceNameErrors;
  onChange: (names: SourceNames) => void;
}

export function SourceNameFields({ source, names, errors, onChange }: SourceNameFieldsProps) {
  const fields = NAME_FIELDS[source];
  if (!fields) return null;
  return (
    <SpaceBetween size="l">
      {fields.map(({ field, label, description, isOptional }) => (
        <FormField
          key={field}
          label={isOptional ? <OptionalLabel text={label} /> : label}
          description={description}
          errorText={errors[field]}
        >
          <Input
            value={names[field]}
            ariaLabel={label}
            onChange={({ detail }) => onChange({ ...names, [field]: detail.value.trim() })}
          />
        </FormField>
      ))}
    </SpaceBetween>
  );
}
