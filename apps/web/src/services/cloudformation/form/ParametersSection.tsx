import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import type { TemplateSummary } from '../cloudformation-types';
import {
  isListType,
  type ParameterDraft,
  type ParameterField,
  usesHiddenDefault,
  validateParameter,
} from './parameter-drafts';

const PLAIN_TYPES: readonly string[] = ['String', 'Number'];

interface ParameterControlProps {
  field: ParameterField;
  onChange: (changes: Partial<ParameterDraft>) => void;
}

function ParameterControl({ field, onChange }: ParameterControlProps) {
  const { parameter, draft, isMasked } = field;
  const { type, allowedValues } = parameter;
  if (allowedValues.length > 0 && !isMasked && isListType(type)) {
    const chosen = draft.value ? draft.value.split(',').map((value) => value.trim()) : [];
    return (
      <Multiselect
        selectedOptions={chosen.map((value) => ({ value, label: value }))}
        options={allowedValues.map((value) => ({ value, label: value }))}
        placeholder="Choose values"
        onChange={({ detail }) =>
          onChange({ value: detail.selectedOptions.map(({ value }) => value).join(',') })
        }
      />
    );
  }
  if (allowedValues.length > 0 && !isMasked) {
    return (
      <Select
        selectedOption={draft.value ? { value: draft.value, label: draft.value } : null}
        options={allowedValues.map((value) => ({ value, label: value }))}
        placeholder="Choose a value"
        onChange={({ detail }) => onChange({ value: detail.selectedOption.value ?? '' })}
      />
    );
  }
  return (
    <Input
      value={draft.value}
      type={isMasked ? 'password' : 'text'}
      // The browser must not keep a secret of a template
      autoComplete={isMasked ? 'new-password' : false}
      inputMode={type === 'Number' ? 'decimal' : undefined}
      disabled={draft.usesPrevious}
      placeholder={draft.usesPrevious ? undefined : `Enter ${type}`}
      onChange={({ detail }) => onChange({ value: detail.value })}
    />
  );
}

function constraintOf(field: ParameterField): ReactNode {
  const { parameter } = field;
  const texts = [
    usesHiddenDefault(field) &&
      'The template has a default for this hidden parameter. Leave the field empty to use it.',
    !PLAIN_TYPES.includes(parameter.type) && `Type: ${parameter.type}.`,
    isListType(parameter.type) &&
      parameter.allowedValues.length === 0 &&
      'Separate the values with commas.',
    field.isMasked &&
      parameter.allowedValues.length > 0 &&
      `Allowed values: ${parameter.allowedValues.join(', ')}.`,
  ].filter(Boolean);
  return texts.length > 0 ? texts.join(' ') : undefined;
}

interface ParameterFormFieldProps extends ParameterControlProps {
  showsErrors: boolean;
}

function ParameterFormField({ field, onChange, showsErrors }: ParameterFormFieldProps) {
  const { parameter, previous, isMasked, draft } = field;
  return (
    <SpaceBetween size="xs">
      <FormField
        stretch
        label={parameter.label ?? parameter.key}
        description={
          parameter.label ? (
            <>
              {parameter.key}
              {parameter.description && ` - ${parameter.description}`}
            </>
          ) : (
            parameter.description
          )
        }
        constraintText={constraintOf(field)}
        errorText={showsErrors ? validateParameter(field) : null}
      >
        <ParameterControl field={field} onChange={onChange} />
      </FormField>
      {isMasked && previous && (
        <Checkbox
          checked={draft.usesPrevious}
          ariaLabel={`Use previous value of ${parameter.key}`}
          onChange={({ detail }) => onChange({ value: '', usesPrevious: detail.checked })}
        >
          Use previous value
        </Checkbox>
      )}
    </SpaceBetween>
  );
}

interface FieldGroup {
  label: string | null;
  fields: ParameterField[];
}

/** The groups that the template asks for, and what is in none of them last. */
function groupFields(fields: readonly ParameterField[], summary: TemplateSummary): FieldGroup[] {
  const groups = summary.parameterGroups.map(({ label, keys }) => ({
    label,
    fields: keys.flatMap((key) => fields.find(({ parameter }) => parameter.key === key) ?? []),
  }));
  const grouped = new Set(groups.flatMap((group) => group.fields));
  const others = fields.filter((field) => !grouped.has(field));
  return [
    ...groups,
    { label: groups.length > 0 ? 'Other parameters' : null, fields: others },
  ].filter((group) => group.fields.length > 0);
}

interface ParametersSectionProps {
  fields: readonly ParameterField[];
  summary: TemplateSummary;
  onChange: (key: string, draft: ParameterDraft) => void;
  showsErrors: boolean;
}

export function ParametersSection({
  fields,
  summary,
  onChange,
  showsErrors,
}: ParametersSectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Parameters are defined in your template and allow you to input custom values when you create or update a stack."
        >
          Parameters
        </Header>
      }
    >
      {fields.length === 0 ? (
        <Box textAlign="center" color="text-body-secondary">
          <Box variant="strong" color="inherit">
            No parameters
          </Box>
          <Box color="inherit">There are no parameters defined in your template</Box>
        </Box>
      ) : (
        <SpaceBetween size="l">
          {groupFields(fields, summary).map((group, index) => (
            <SpaceBetween key={group.label ?? index} size="l">
              {group.label && <Box variant="h3">{group.label}</Box>}
              {group.fields.map((field) => (
                <ParameterFormField
                  key={field.parameter.key}
                  field={field}
                  showsErrors={showsErrors}
                  onChange={(changes) =>
                    onChange(field.parameter.key, { ...field.draft, ...changes })
                  }
                />
              ))}
            </SpaceBetween>
          ))}
        </SpaceBetween>
      )}
    </Container>
  );
}
