import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import type { ReactNode } from 'react';

import {
  MAX_PATTERN_LENGTH,
  MAX_VALUE_LENGTH,
  type ParameterErrors,
  type ParameterSettings,
} from '../parameter-validation';
import { toTextareaValue } from '../line-breaks';
import type { ParameterTier } from '../ssm-types';
import { DataTypeField } from './DataTypeField';
import { KeyField } from './KeyField';
import { OptionalLabel } from './OptionalLabel';
import { TierField } from './TierField';

const VALUE_ROWS = 3;

interface ParameterDetailsContainerProps {
  /** Both forms show the name and the type in their own way: only a new parameter has a choice. */
  nameField: ReactNode;
  typeField: ReactNode;
  isSecure: boolean;
  dataTypes: readonly string[];
  storedTier?: ParameterTier;
  /** Another client stored line breaks, which a field of one line would take out. */
  hasLongDescription?: boolean;
  values: ParameterSettings;
  errors: ParameterErrors;
  onChange: (changes: Partial<ParameterSettings>) => void;
}

export function ParameterDetailsContainer({
  nameField,
  typeField,
  isSecure,
  dataTypes,
  storedTier,
  hasLongDescription = false,
  values,
  errors,
  onChange,
}: ParameterDetailsContainerProps) {
  return (
    <Container header={<Header variant="h2">Parameter details</Header>}>
      <SpaceBetween size="l">
        {nameField}
        <FormField
          label={<OptionalLabel>Description</OptionalLabel>}
          errorText={errors.description}
          stretch
        >
          {hasLongDescription ? (
            <Textarea
              value={toTextareaValue(values.description)}
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          ) : (
            <Input
              value={values.description}
              ariaLabel="Description"
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          )}
        </FormField>
        <TierField
          value={values.tier}
          storedTier={storedTier}
          onChange={(tier) => onChange({ tier })}
        />
        {typeField}
        <DataTypeField
          value={values.dataType}
          options={dataTypes}
          tier={values.tier}
          isStored={storedTier !== undefined}
          errorText={errors.dataType}
          onChange={(dataType) => onChange({ dataType })}
          onSwitchToAdvanced={() => onChange({ tier: 'Advanced' })}
        />
        {isSecure && (
          <KeyField
            value={values.keyId}
            errorText={errors.keyId}
            onChange={(keyId) => onChange({ keyId })}
          />
        )}
        <FormField
          label="Value"
          errorText={errors.value}
          constraintText={`Maximum length ${MAX_VALUE_LENGTH[values.tier]} characters.`}
          stretch
        >
          <Textarea
            value={toTextareaValue(values.value)}
            rows={VALUE_ROWS}
            placeholder={
              isSecure
                ? 'Parameter value to encrypt with selected KMS key.'
                : 'Unencrypted parameter value.'
            }
            // The browser must not keep or send a secret for its suggestions
            autoComplete={false}
            spellcheck={false}
            onChange={({ detail }) => onChange({ value: detail.value })}
          />
        </FormField>
        <FormField
          label={<OptionalLabel>Allowed pattern</OptionalLabel>}
          description="A regular expression the whole value must match."
          constraintText={`Maximum length ${MAX_PATTERN_LENGTH} characters. Leave empty for no pattern.`}
          errorText={errors.allowedPattern}
          stretch
        >
          <Input
            value={values.allowedPattern}
            placeholder="^\d+$"
            ariaLabel="Allowed pattern"
            onChange={({ detail }) => onChange({ allowedPattern: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
