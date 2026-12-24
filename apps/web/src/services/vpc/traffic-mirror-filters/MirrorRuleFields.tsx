import type { ReactNode } from 'react';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';

import { OptionalLabel } from '../components/OptionalLabel';
import { DescriptionField } from '../components/DescriptionField';
import type { MirrorRuleAction } from './filters-api';
import {
  CUSTOM_PROTOCOL,
  hasPorts,
  type MirrorRuleDraft,
  PROTOCOL_OPTIONS,
  validateRuleDraft,
} from './mirror-rules';

const ACTION_OPTIONS = [
  { value: 'accept', label: 'accept' },
  { value: 'reject', label: 'reject' },
];

interface TextFieldProps {
  label: ReactNode;
  value: string;
  errorText: string | undefined;
  placeholder?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

function TextField({ label, value, errorText, placeholder, disabled, onChange }: TextFieldProps) {
  return (
    <FormField label={label} errorText={errorText}>
      <Input
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

interface MirrorRuleFieldsProps {
  draft: MirrorRuleDraft;
  /** The numbers of the other rules in the same direction. */
  takenNumbers: readonly number[];
  columns: number;
  showErrors: boolean;
  onChange: (changes: Partial<MirrorRuleDraft>) => void;
}

/** The fields of one filter rule, on the create page and in the rule dialogs. */
export function MirrorRuleFields({
  draft,
  takenNumbers,
  columns,
  showErrors,
  onChange,
}: MirrorRuleFieldsProps) {
  const errors = showErrors ? validateRuleDraft(draft, takenNumbers) : {};
  const hasNoPorts = !hasPorts(draft.protocol);
  return (
    <ColumnLayout columns={columns}>
      <TextField
        label="Number"
        value={draft.ruleNumber}
        errorText={errors.ruleNumber}
        onChange={(ruleNumber) => onChange({ ruleNumber })}
      />
      <FormField label="Rule action">
        <Select
          options={ACTION_OPTIONS}
          selectedOption={ACTION_OPTIONS.find(({ value }) => value === draft.ruleAction) ?? null}
          onChange={({ detail }) =>
            onChange({ ruleAction: detail.selectedOption.value as MirrorRuleAction })
          }
        />
      </FormField>
      <FormField label="Protocol">
        <Select
          options={PROTOCOL_OPTIONS}
          selectedOption={PROTOCOL_OPTIONS.find(({ value }) => value === draft.protocol) ?? null}
          onChange={({ detail }) => onChange({ protocol: detail.selectedOption.value ?? '' })}
        />
      </FormField>
      {draft.protocol === CUSTOM_PROTOCOL && (
        <TextField
          label="Protocol number"
          value={draft.protocolNumber}
          errorText={errors.protocolNumber}
          onChange={(protocolNumber) => onChange({ protocolNumber })}
        />
      )}
      <TextField
        label={<OptionalLabel text="Source port range" />}
        value={hasNoPorts ? '' : draft.sourcePorts}
        placeholder={hasNoPorts ? 'Not for this protocol' : 'All ports'}
        disabled={hasNoPorts}
        errorText={errors.sourcePorts}
        onChange={(sourcePorts) => onChange({ sourcePorts })}
      />
      <TextField
        label={<OptionalLabel text="Destination port range" />}
        value={hasNoPorts ? '' : draft.destinationPorts}
        placeholder={hasNoPorts ? 'Not for this protocol' : 'All ports'}
        disabled={hasNoPorts}
        errorText={errors.destinationPorts}
        onChange={(destinationPorts) => onChange({ destinationPorts })}
      />
      <TextField
        label="Source CIDR block"
        value={draft.sourceCidr}
        errorText={errors.sourceCidr}
        onChange={(sourceCidr) => onChange({ sourceCidr })}
      />
      <TextField
        label="Destination CIDR block"
        value={draft.destinationCidr}
        errorText={errors.destinationCidr}
        onChange={(destinationCidr) => onChange({ destinationCidr })}
      />
      <DescriptionField
        value={draft.description}
        showErrors={showErrors}
        onChange={(description) => onChange({ description })}
      />
    </ColumnLayout>
  );
}
