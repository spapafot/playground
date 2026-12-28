import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { ChangedFieldsAlert } from '../../../../../components/ChangedFieldsAlert';
import { FormModal } from '../../../../../components/FormModal';
import type { PolicyDefinition } from '../../safeguards-types';
import {
  BUILT_IN_TYPE_OPTIONS,
  type DefinitionVariable,
  descriptionError,
  nameError,
  rulesWithVariable,
  variableTypeLabel,
  withVariable,
} from './definition-items';
import { type DefinitionItemModalProps, useDefinitionItemForm } from './use-definition-item-form';

interface VariableValues {
  name: string;
  type: string;
  description: string;
}

/** Adds or edits one variable; built without a capture. Mount it only while it is open. */
export function VariableModal({
  policyId,
  definition,
  item: variable,
  onDismiss,
}: DefinitionItemModalProps<DefinitionVariable>) {
  const form = useDefinitionItemForm({
    policyId,
    definition,
    isNew: !variable,
    toValues: ({ variables }: PolicyDefinition): VariableValues => {
      const stored = variables.find(({ name }) => name === variable?.name) ?? variable;
      return {
        name: stored?.name ?? '',
        type: stored?.type ?? '',
        description: stored?.description ?? '',
      };
    },
    describe: ({ name, type, description }) => ({
      Name: name,
      Type: type,
      Description: description,
    }),
    validate: ({ name, type, description }, { variables }) => ({
      name: nameError(
        name.trim(),
        variables.map((other) => other.name).filter((other) => other !== variable?.name),
      ),
      type: type ? undefined : 'Choose a type.',
      description: description.trim()
        ? descriptionError(description.trim())
        : 'Enter a description.',
    }),
    apply: (current, { name, type, description }) =>
      withVariable(
        current,
        { name: name.trim(), type, description: description.trim() },
        variable?.name,
      ),
    savedText: ({ name }) => `Variable ${name.trim()} was ${variable ? 'updated' : 'added'}.`,
    onDismiss,
  });
  const isUsed = variable !== undefined && rulesWithVariable(definition, variable.name).length > 0;
  const typeOptions = [
    ...BUILT_IN_TYPE_OPTIONS,
    ...definition.types.map(({ name }) => ({ value: name, label: name })),
  ];
  const { type } = form.values;

  return (
    <FormModal
      header={variable ? `Edit variable ${variable.name}` : 'Add variable'}
      saveLabel={variable ? undefined : 'Add variable'}
      {...form.modalProps}
    >
      <SpaceBetween size="l">
        <FormField
          label="Name"
          constraintText={
            isUsed
              ? 'Rules use this variable, so its name stays.'
              : 'Up to 64 letters, numbers and underscores. The first one is a letter.'
          }
          errorText={form.errors.name}
        >
          <Input
            spellcheck={false}
            disabled={isUsed}
            value={form.values.name}
            onChange={({ detail }) => form.change({ name: detail.value })}
          />
        </FormField>
        <FormField label="Type" errorText={form.errors.type}>
          <Select
            placeholder="Choose a type"
            selectedOption={
              type ? { value: type, label: variableTypeLabel(type, definition.types) } : null
            }
            options={typeOptions}
            onChange={({ detail }) => form.change({ type: detail.selectedOption.value ?? '' })}
          />
        </FormField>
        <FormField
          stretch
          label="Description"
          description="Say what the variable holds and in which unit. Bedrock uses it to match text to the variable."
          errorText={form.errors.description}
        >
          <Textarea
            rows={3}
            value={form.values.description}
            onChange={({ detail }) => form.change({ description: detail.value })}
          />
        </FormField>
        {form.hasChanged && (
          <ChangedFieldsAlert setting="The definition" replaced={form.replaced} />
        )}
      </SpaceBetween>
    </FormModal>
  );
}
