import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { JsonBlock } from '../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../config';
import { OptionalHeading } from './OptionalHeading';
import {
  BACKOFF_FUNCTIONS,
  buildDeliveryPolicy,
  CONSTRAINTS,
  CONTENT_TYPES,
  DEFAULT_DELIVERY_POLICY_VALUES,
  editDeliveryPolicy,
  formatJson,
  type BackoffFunction,
  type DeliveryPolicyField,
  type DeliveryPolicyValues,
} from './topic-form-model';
import type { TopicFormSectionProps } from './topic-form-types';

interface NumberFieldDefinition {
  field: DeliveryPolicyField;
  label: string;
  constraint: string;
  /** Unit shown after the value in the read-only view. */
  unit?: string;
  optional?: boolean;
}

const NUMBER_FIELDS: NumberFieldDefinition[] = [
  { field: 'numRetries', label: 'Number of retries', constraint: CONSTRAINTS.numRetries },
  {
    field: 'numNoDelayRetries',
    label: 'Retries without delay',
    constraint: CONSTRAINTS.retryCount,
  },
  {
    field: 'minDelayTarget',
    label: 'Minimum delay',
    constraint: CONSTRAINTS.delay,
    unit: 'seconds',
  },
  {
    field: 'maxDelayTarget',
    label: 'Maximum delay',
    constraint: CONSTRAINTS.delay,
    unit: 'seconds',
  },
  {
    field: 'numMinDelayRetries',
    label: 'Minimum delay retries',
    constraint: CONSTRAINTS.retryCount,
  },
  {
    field: 'numMaxDelayRetries',
    label: 'Maximum delay retries',
    constraint: CONSTRAINTS.retryCount,
  },
  {
    field: 'maxReceivesPerSecond',
    label: 'Maximum receive rate',
    constraint: CONSTRAINTS.maxReceivesPerSecond,
    optional: true,
  },
];

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function formatNumberValue(definition: NumberFieldDefinition, text: string): string {
  if (text.trim() === '') {
    return EMPTY_VALUE;
  }
  return definition.unit ? `${text} ${definition.unit}` : text;
}

function ReadOnlyPolicy({ policy }: { policy: DeliveryPolicyValues }) {
  return (
    <KeyValuePairs
      columns={2}
      items={[
        ...NUMBER_FIELDS.map((definition) => ({
          label: definition.label,
          value: formatNumberValue(definition, policy[definition.field]),
        })),
        { label: 'Content-Type', value: policy.headerContentType },
        { label: 'Retry-backoff function', value: capitalize(policy.backoffFunction) },
        {
          label: 'Override subscription policy',
          value: policy.disableSubscriptionOverrides ? 'True' : 'False',
        },
      ]}
    />
  );
}

interface EditablePolicyProps {
  policy: DeliveryPolicyValues;
  errors: Partial<Record<DeliveryPolicyField, string>>;
  onChange: (changes: Partial<DeliveryPolicyValues>) => void;
}

function EditablePolicy({ policy, errors, onChange }: EditablePolicyProps) {
  const contentTypes = CONTENT_TYPES.includes(policy.headerContentType)
    ? CONTENT_TYPES
    : [policy.headerContentType, ...CONTENT_TYPES];

  return (
    <SpaceBetween size="m">
      {NUMBER_FIELDS.map((definition) => (
        <FormField
          key={definition.field}
          label={
            definition.optional ? <OptionalHeading text={definition.label} /> : definition.label
          }
          constraintText={definition.constraint}
          errorText={errors[definition.field]}
        >
          <Input
            type="number"
            inputMode="numeric"
            ariaLabel={definition.label}
            value={policy[definition.field]}
            onChange={({ detail }) => onChange({ [definition.field]: detail.value })}
          />
        </FormField>
      ))}
      <FormField label="Content-Type">
        <Select
          ariaLabel="Content-Type"
          selectedOption={{ value: policy.headerContentType, label: policy.headerContentType }}
          options={contentTypes.map((contentType) => ({ value: contentType, label: contentType }))}
          onChange={({ detail }) =>
            onChange({ headerContentType: detail.selectedOption.value ?? policy.headerContentType })
          }
        />
      </FormField>
      <FormField label="Retry-backoff function">
        <Select
          ariaLabel="Retry-backoff function"
          selectedOption={{
            value: policy.backoffFunction,
            label: capitalize(policy.backoffFunction),
          }}
          options={BACKOFF_FUNCTIONS.map((backoffFunction) => ({
            value: backoffFunction,
            label: capitalize(backoffFunction),
          }))}
          onChange={({ detail }) =>
            onChange({ backoffFunction: detail.selectedOption.value as BackoffFunction })
          }
        />
      </FormField>
      <Checkbox
        checked={policy.disableSubscriptionOverrides}
        onChange={({ detail }) => onChange({ disableSubscriptionOverrides: detail.checked })}
      >
        Override subscription policy
      </Checkbox>
    </SpaceBetween>
  );
}

export function DeliveryPolicySection({ mode, values, errors, onChange }: TopicFormSectionProps) {
  const shownPolicy = values.useDefaultDeliveryPolicy
    ? DEFAULT_DELIVERY_POLICY_VALUES
    : values.deliveryPolicy;
  const previewPolicy = values.useDefaultDeliveryPolicy
    ? buildDeliveryPolicy(shownPolicy)
    : editDeliveryPolicy(values.storedDeliveryPolicy, shownPolicy);

  return (
    <ExpandableSection
      variant="container"
      headingTagOverride="h2"
      defaultExpanded={mode === 'edit'}
      headerText={<OptionalHeading text="Delivery policy (HTTP/S)" />}
      headerInfo={<InfoLink topic="Delivery policy (HTTP/S)" />}
      headerDescription={
        'The policy defines how Amazon SNS retries failed deliveries to HTTP/S endpoints. To ' +
        'modify the default settings, expand this section.'
      }
    >
      <ColumnLayout columns={2}>
        <SpaceBetween size="l">
          <Checkbox
            checked={values.useDefaultDeliveryPolicy}
            onChange={({ detail }) => onChange({ useDefaultDeliveryPolicy: detail.checked })}
          >
            Use the default delivery policy
          </Checkbox>
          {values.useDefaultDeliveryPolicy ? (
            <ReadOnlyPolicy policy={shownPolicy} />
          ) : (
            <EditablePolicy
              policy={values.deliveryPolicy}
              errors={errors.deliveryPolicy}
              onChange={(changes) =>
                onChange({ deliveryPolicy: { ...values.deliveryPolicy, ...changes } })
              }
            />
          )}
        </SpaceBetween>
        <SpaceBetween size="xs">
          <Box color="text-body-secondary">JSON preview</Box>
          <JsonBlock label="Delivery policy JSON preview" text={formatJson(previewPolicy)} />
        </SpaceBetween>
      </ColumnLayout>
    </ExpandableSection>
  );
}
