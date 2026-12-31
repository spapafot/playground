import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import type { RecordType } from '../../route53-types';
import { endpointsFor } from '../alias-endpoints';
import { RECORD_TYPE_DESCRIPTIONS, recordTypeLabel } from '../record-types';
import { valuePlaceholder } from '../record-values';
import type { RecordFieldProps } from './field-props';
import './record-fields.css';

const TTL_BUTTONS = [
  { text: '1m', label: 'Set the TTL to 1 minute', seconds: 60 },
  { text: '1h', label: 'Set the TTL to 1 hour', seconds: 3600 },
  { text: '1d', label: 'Set the TTL to 1 day', seconds: 86_400 },
];
const TYPE_OPTIONS = RECORD_TYPE_DESCRIPTIONS.map(([type]) => ({
  value: type,
  label: recordTypeLabel(type),
}));
const VALUE_ROWS = 4;

interface DescribedFieldProps extends RecordFieldProps {
  /** The wizard explains its fields, the quick form doesn't. */
  description?: ReactNode;
}

interface RecordNameFieldProps extends DescribedFieldProps {
  /** What stands behind the name. */
  zoneName: string;
  disabled?: boolean;
}

export function RecordNameField({
  values,
  errors,
  onChange,
  description,
  zoneName,
  disabled,
}: RecordNameFieldProps) {
  return (
    <FormField
      label="Record name"
      info={<InfoLink topic="Record name" />}
      description={description}
      constraintText="Keep blank to create a record for the root domain."
      errorText={errors.subdomain}
      stretch
    >
      <div className="pg-r53-field-row pg-r53-field-row-halves">
        <Input
          value={values.subdomain}
          placeholder="subdomain"
          spellcheck={false}
          disabled={disabled}
          onChange={({ detail }) => onChange({ subdomain: detail.value })}
        />
        <Box padding={{ top: 'xxs' }}>{zoneName}</Box>
      </div>
    </FormField>
  );
}

interface RecordTypeFieldProps extends DescribedFieldProps {
  disabled?: boolean;
  constraintText?: string;
}

export function RecordTypeField({
  values,
  onChange,
  description,
  constraintText,
  disabled,
}: RecordTypeFieldProps) {
  function changeType(newType: RecordType): void {
    const keepsEndpoint = endpointsFor(newType).some(
      (endpoint) => endpoint !== 'record' && endpoint === values.aliasEndpoint,
    );
    onChange({
      type: newType,
      // A record of another type is another target, and most types have only that kind
      ...(!keepsEndpoint && { aliasEndpoint: null, aliasTarget: null }),
    });
  }

  return (
    <FormField
      label="Record type"
      info={<InfoLink topic="Record type" />}
      description={description}
      constraintText={constraintText}
      stretch
    >
      <Select
        filteringType="auto"
        disabled={disabled}
        options={TYPE_OPTIONS}
        selectedOption={{ value: values.type, label: recordTypeLabel(values.type) }}
        onChange={({ detail }) => changeType(detail.selectedOption.value as RecordType)}
      />
    </FormField>
  );
}

/** The values of a record that is no alias, one on each line. */
export function ValueTextarea({ values, onChange }: Pick<RecordFieldProps, 'values' | 'onChange'>) {
  return (
    <Textarea
      value={values.valueText}
      rows={VALUE_ROWS}
      placeholder={valuePlaceholder(values.type)}
      spellcheck={false}
      onChange={({ detail }) => onChange({ valueText: detail.value })}
    />
  );
}

export function TtlField({ values, errors, onChange, description }: DescribedFieldProps) {
  return (
    <FormField
      label="TTL (seconds)"
      info={<InfoLink topic="TTL (seconds)" />}
      description={description}
      constraintText="Recommended values: 60 to 172800 (two days)"
      errorText={errors.ttl}
      stretch
    >
      <div className="pg-r53-field-row">
        <Input
          type="number"
          inputMode="numeric"
          value={values.ttl}
          onChange={({ detail }) => onChange({ ttl: detail.value })}
        />
        <SpaceBetween direction="horizontal" size="xs">
          {TTL_BUTTONS.map(({ text, label, seconds }) => (
            <Button
              key={text}
              formAction="none"
              ariaLabel={label}
              onClick={() => onChange({ ttl: String(seconds) })}
            >
              {text}
            </Button>
          ))}
        </SpaceBetween>
      </div>
    </FormField>
  );
}

export function RecordIdField({ values, errors, onChange }: RecordFieldProps) {
  return (
    <FormField
      label="Record ID"
      info={<InfoLink topic="Record ID" />}
      errorText={errors.recordId}
      stretch
    >
      <Input
        value={values.recordId}
        placeholder="US West load balancer"
        onChange={({ detail }) => onChange({ recordId: detail.value })}
      />
    </FormField>
  );
}

export function EvaluateTargetHealthField({ values, onChange }: RecordFieldProps) {
  const { aliasEndpoint, evaluateTargetHealth } = values;
  return (
    <FormField label="Evaluate target health">
      <Toggle
        checked={evaluateTargetHealth}
        // A stored "Yes" can still be turned off
        disabled={aliasEndpoint === 'cloudfront-distribution' && !evaluateTargetHealth}
        onChange={({ detail }) =>
          onChange({ evaluateTargetHealth: detail.checked, healthBeforeDistribution: null })
        }
      >
        {evaluateTargetHealth ? 'Yes' : 'No'}
      </Toggle>
    </FormField>
  );
}
