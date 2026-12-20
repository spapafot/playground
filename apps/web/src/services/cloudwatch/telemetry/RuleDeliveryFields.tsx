import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonEditor } from '../../../components/JsonEditor';
import { availableLogTypes, usedTagFields } from './rule-delivery-form';
import { LOG_TYPE_LABELS, MSK_MONITORING_OPTIONS, OUTPUT_FORMAT_OPTIONS } from './telemetry-labels';
import type { TelemetryRuleFormErrors, TelemetryRuleFormValues } from './telemetry-rule-form';

const SELECTORS_EDITOR_HEIGHT = 200;

export interface DeliveryFieldsProps {
  values: TelemetryRuleFormValues;
  errors: TelemetryRuleFormErrors;
  onChange: (changes: Partial<TelemetryRuleFormValues>) => void;
}

function selected(
  options: readonly SelectProps.Option[],
  value: string,
): SelectProps.Option | null {
  return options.find((option) => option.value === value) ?? null;
}

/** "Log types": for resource types that deliver several kinds of logs. */
export function LogTypesField({ values, onChange }: Omit<DeliveryFieldsProps, 'errors'>) {
  const options = availableLogTypes(values).map((type) => ({
    value: type,
    label: LOG_TYPE_LABELS[type] ?? type,
  }));
  if (options.length === 0) return null;
  return (
    <FormField
      label="Log types - optional"
      description="Without a choice, the rule turns on the resource's default log types."
    >
      <Multiselect
        selectedOptions={options.filter((option) => values.logTypes.includes(option.value))}
        options={options}
        placeholder="Choose log types"
        onChange={({ detail }) =>
          onChange({
            logTypes: detail.selectedOptions.flatMap((option) =>
              option.value ? [option.value] : [],
            ),
          })
        }
      />
    </FormField>
  );
}

export function KmsKeyArnField({ values, errors, onChange }: DeliveryFieldsProps) {
  return (
    <FormField
      label="KMS key ARN - optional"
      description="Encrypts the log groups the rule creates with your own KMS key. Without one, CloudWatch Logs encrypts them."
      errorText={errors.kmsKeyArn}
    >
      <Input
        value={values.kmsKeyArn}
        placeholder="arn:aws:kms:us-east-1:111122223333:key/<key id>"
        onChange={({ detail }) => onChange({ kmsKeyArn: detail.value })}
      />
    </FormField>
  );
}

/** The flow log format, the tag key of each EC2 tag field it uses and drift updates. */
export function VpcFlowLogFormatFields({ values, errors, onChange }: DeliveryFieldsProps) {
  // Its own SpaceBetween: a SpaceBetween around it treats a fragment as one child, without gaps
  return (
    <SpaceBetween size="l">
      <FormField
        label="Log format - optional"
        description="The fields of each flow log record, separated by spaces. Without it, flow logs use the default format."
        errorText={errors.logFormat}
      >
        <Input
          value={values.logFormat}
          placeholder="${version} ${account-id} ${interface-id} ${srcaddr} ${dstaddr}"
          onChange={({ detail }) => onChange({ logFormat: detail.value })}
        />
      </FormField>
      {usedTagFields(values.logFormat).map((definition) => (
        <FormField
          key={definition.field}
          label={`${definition.label} key`}
          description={`The tag whose value fills \${${definition.field}}.`}
          errorText={errors[`tagKeys.${definition.field}`]}
        >
          <Input
            value={values.tagKeys[definition.field] ?? ''}
            onChange={({ detail }) =>
              onChange({ tagKeys: { ...values.tagKeys, [definition.field]: detail.value } })
            }
          />
        </FormField>
      ))}
      <FormField label="Configuration updates">
        <Checkbox
          checked={values.allowFieldUpdates}
          description="Replaces flow logs the rule created when their settings no longer match the rule."
          onChange={({ detail }) => onChange({ allowFieldUpdates: detail.checked })}
        >
          Update flow logs automatically
        </Checkbox>
      </FormField>
    </SpaceBetween>
  );
}

export function LoadBalancerLoggingContainer({ values, errors, onChange }: DeliveryFieldsProps) {
  return (
    <Container header={<Header variant="h2">Load balancer logs</Header>}>
      <SpaceBetween size="l">
        <FormField label="Output format">
          <Select
            selectedOption={selected(OUTPUT_FORMAT_OPTIONS, values.outputFormat)}
            options={OUTPUT_FORMAT_OPTIONS}
            onChange={({ detail }) => onChange({ outputFormat: detail.selectedOption.value ?? '' })}
          />
        </FormField>
        {values.outputFormat !== 'json' && (
          <FormField
            label="Field delimiter - optional"
            description="The characters between the fields of a plain text log entry."
            constraintText="Up to 5 characters."
            errorText={errors.fieldDelimiter}
          >
            <Input
              value={values.fieldDelimiter}
              placeholder=","
              onChange={({ detail }) => onChange({ fieldDelimiter: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}

export function CloudTrailEventsContainer({ values, errors, onChange }: DeliveryFieldsProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Choose the CloudTrail events the rule sends with advanced event selectors, in JSON."
        >
          CloudTrail events
        </Header>
      }
    >
      <FormField
        label="Advanced event selectors - optional"
        constraintText='For example [{ "Name": "Management events", "FieldSelectors": [{ "Field": "eventCategory", "Equals": ["Management"] }] }]'
        errorText={errors.cloudTrailSelectors}
        stretch
      >
        <JsonEditor
          value={values.cloudTrailSelectors}
          onChange={(cloudTrailSelectors) => onChange({ cloudTrailSelectors })}
          ariaLabel="Advanced event selectors"
          height={SELECTORS_EDITOR_HEIGHT}
        />
      </FormField>
    </Container>
  );
}

export function MskMonitoringContainer({ values, onChange }: Omit<DeliveryFieldsProps, 'errors'>) {
  return (
    <Container header={<Header variant="h2">Monitoring</Header>}>
      <FormField
        label="Enhanced monitoring level"
        description="How detailed the metrics of each MSK cluster are."
      >
        <Select
          selectedOption={selected(MSK_MONITORING_OPTIONS, values.mskEnhancedMonitoring)}
          options={MSK_MONITORING_OPTIONS}
          onChange={({ detail }) =>
            onChange({ mskEnhancedMonitoring: detail.selectedOption.value ?? '' })
          }
        />
      </FormField>
    </Container>
  );
}
