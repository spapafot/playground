import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { ChangedFieldsAlert } from '../../../../../components/ChangedFieldsAlert';
import { FormModal } from '../../../../../components/FormModal';
import type { PolicyDefinition } from '../../safeguards-types';
import { type DefinitionType, descriptionError, nameError, withType } from './definition-items';
import { type DefinitionItemModalProps, useDefinitionItemForm } from './use-definition-item-form';

interface ValueDraft {
  value: string;
  description: string;
}

interface TypeValues {
  name: string;
  description: string;
  values: ValueDraft[];
}

const EMPTY_VALUE_DRAFT: ValueDraft = { value: '', description: '' };

/** The error of each value, in the order of the rows; null for a right one. */
function valueErrors(values: readonly ValueDraft[]): Array<string | null> {
  const names = values.map(({ value }) => value.trim());
  return names.map((name, position) => {
    if (!name) return 'Enter a value.';
    return nameError(name, names.slice(0, position)) ?? null;
  });
}

/** Adds or edits one custom type. Mount it only while it is open. */
export function TypeModal({
  policyId,
  definition,
  item: type,
  onDismiss,
}: DefinitionItemModalProps<DefinitionType>) {
  const form = useDefinitionItemForm({
    policyId,
    definition,
    isNew: !type,
    toValues: ({ types }: PolicyDefinition): TypeValues => {
      const stored = types.find(({ name }) => name === type?.name) ?? type;
      return {
        name: stored?.name ?? '',
        description: stored?.description ?? '',
        values: stored?.values.map(({ value, description }) => ({
          value,
          description: description ?? '',
        })) ?? [EMPTY_VALUE_DRAFT],
      };
    },
    describe: ({ name, description, values }) => ({
      Name: name,
      Description: description,
      Values: values
        .map((value) => (value.description ? `${value.value} (${value.description})` : value.value))
        .join(', '),
    }),
    validate: ({ name, description, values }, { types }) => ({
      name: nameError(
        name.trim(),
        types.map((other) => other.name).filter((other) => other !== type?.name),
      ),
      description: descriptionError(description.trim()),
      values: values.length === 0 ? 'Add a value.' : undefined,
      rows:
        valueErrors(values).some(Boolean) ||
        values.some((value) => descriptionError(value.description.trim()))
          ? 'invalid'
          : undefined,
    }),
    apply: (current, { name, description, values }) =>
      withType(
        current,
        {
          name: name.trim(),
          description: description.trim() || null,
          values: values.map((value) => ({
            value: value.value.trim(),
            description: value.description.trim() || null,
          })),
        },
        type?.name,
      ),
    savedText: ({ name }) =>
      `Custom variable type ${name.trim()} was ${type ? 'updated' : 'added'}.`,
    onDismiss,
  });
  const { values } = form.values;
  const rowErrors = form.errors.rows ? valueErrors(values) : [];

  function changeValue(position: number, changes: Partial<ValueDraft>): void {
    form.change({
      values: values.map((value, index) => (index === position ? { ...value, ...changes } : value)),
    });
  }

  return (
    <FormModal
      size="large"
      header={type ? 'Update custom variable type' : 'Add custom variable type'}
      saveLabel={type ? undefined : 'Add custom variable type'}
      {...form.modalProps}
    >
      <SpaceBetween size="l">
        <FormField
          label="Name"
          constraintText={
            type
              ? 'Variables of this type take over a new name.'
              : 'The name can have up to 64 characters.'
          }
          errorText={form.errors.name}
        >
          <Input
            spellcheck={false}
            placeholder="MyTypeName"
            value={form.values.name}
            onChange={({ detail }) => form.change({ name: detail.value })}
          />
        </FormField>
        <FormField
          stretch
          label={
            <>
              Description <i>- optional</i>
            </>
          }
          constraintText="The description can have up to 1024 characters."
          errorText={form.errors.description}
        >
          <Textarea
            rows={3}
            placeholder="Custom variable type description"
            value={form.values.description}
            onChange={({ detail }) => form.change({ description: detail.value })}
          />
        </FormField>
        <FormField
          stretch
          label="Values"
          description="Enter a value and a description"
          errorText={form.errors.values}
        >
          <AttributeEditor
            items={values}
            addButtonText="Add new"
            removeButtonText="Remove"
            removeButtonAriaLabel={({ value }) => `Remove value ${value}`}
            empty="No values"
            definition={[
              {
                label: 'Value',
                errorText: (_value, position) => rowErrors[position],
                control: ({ value }, position) => (
                  <Input
                    spellcheck={false}
                    placeholder="Enter value"
                    value={value}
                    onChange={({ detail }) => changeValue(position, { value: detail.value })}
                  />
                ),
              },
              {
                label: (
                  <>
                    Description <i>- optional</i>
                  </>
                ),
                errorText: ({ description }) =>
                  form.errors.rows ? descriptionError(description.trim()) : undefined,
                control: ({ description }, position) => (
                  <Input
                    placeholder="Enter description"
                    value={description}
                    onChange={({ detail }) => changeValue(position, { description: detail.value })}
                  />
                ),
              },
            ]}
            onAddButtonClick={() => form.change({ values: [...values, EMPTY_VALUE_DRAFT] })}
            onRemoveButtonClick={({ detail }) =>
              form.change({ values: values.filter((_value, index) => index !== detail.itemIndex) })
            }
          />
        </FormField>
        {form.hasChanged && (
          <ChangedFieldsAlert setting="The definition" replaced={form.replaced} />
        )}
      </SpaceBetween>
    </FormModal>
  );
}
