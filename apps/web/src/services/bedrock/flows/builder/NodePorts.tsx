import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { type DraftInput, newKey, uniqueName } from './flow-draft';
import { type NodeFieldsProps, replaceItem } from './node-fields';
import { DATA_TYPES, NODE_TYPE_FORMS, WHOLE_INPUT } from './node-types';

interface DataTypeSelectProps {
  value: string;
  ariaLabel?: string;
  disabled: boolean;
  onChange: (type: string) => void;
}

function DataTypeSelect({ value, ariaLabel, disabled, onChange }: DataTypeSelectProps) {
  return (
    <Select
      selectedOption={{ value, label: value }}
      options={DATA_TYPES.map((type) => ({ value: type, label: type }))}
      ariaLabel={ariaLabel}
      disabled={disabled}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? value)}
    />
  );
}

/** The inputs of a node: their names, their types and what they take from the connection. */
export function NodeInputs({ node, errorOf, onChange }: NodeFieldsProps) {
  const inputs = node.inputs ?? [];
  const { hasOwnInputs = false, maxInputs, fixedTypes = [] } = NODE_TYPE_FORMS[node.type] ?? {};

  function changeInput(key: string, changes: Partial<DraftInput>): void {
    onChange((current) => ({ ...current, inputs: replaceItem(current.inputs, key, changes) }));
  }

  function addInput(): void {
    onChange((current) => {
      const names = (current.inputs ?? []).map(({ name }) => name);
      const name = uniqueName('input', names);
      return {
        ...current,
        inputs: [
          ...(current.inputs ?? []),
          { key: newKey(), name, type: 'String', expression: WHOLE_INPUT },
        ],
      };
    });
  }

  return (
    <FormField
      stretch
      label="Inputs"
      description={`An expression picks a part of what arrives: ${WHOLE_INPUT} is all of it, ${WHOLE_INPUT}.title the member "title" of an object.`}
    >
      <AttributeEditor
        items={inputs}
        addButtonText="Add input"
        removeButtonText="Remove input"
        removeButtonAriaLabel={({ name }) => `Remove input ${name}`}
        hideAddButton={!hasOwnInputs}
        disableAddButton={maxInputs !== undefined && inputs.length >= maxInputs}
        additionalInfo={
          maxInputs === undefined ? undefined : `You can add up to ${maxInputs} inputs.`
        }
        isItemRemovable={() => hasOwnInputs}
        empty="No inputs"
        definition={[
          {
            label: 'Input name',
            control: ({ key, name }) => (
              <Input
                value={name}
                readOnly={!hasOwnInputs}
                onChange={({ detail }) => changeInput(key, { name: detail.value })}
              />
            ),
            errorText: ({ key }) => errorOf(key, 'name'),
          },
          {
            label: 'Type',
            control: ({ key, name, type }) => (
              <DataTypeSelect
                value={type}
                disabled={fixedTypes.includes(name)}
                onChange={(newType) => changeInput(key, { type: newType })}
              />
            ),
          },
          {
            label: 'Expression',
            control: ({ key, expression }) => (
              <Input
                value={expression}
                onChange={({ detail }) => changeInput(key, { expression: detail.value })}
              />
            ),
            errorText: ({ key }) => errorOf(key, 'expression'),
          },
        ]}
        onAddButtonClick={addInput}
        onRemoveButtonClick={({ detail }) => {
          const removedKey = inputs[detail.itemIndex]?.key;
          onChange((current) => ({
            ...current,
            inputs: (current.inputs ?? []).filter(({ key }) => key !== removedKey),
          }));
        }}
      />
    </FormField>
  );
}

/** One type field per output, whose names are Bedrock's. Not for a node without outputs. */
export function NodeOutputs({ node, onChange }: Omit<NodeFieldsProps, 'errorOf'>) {
  const { fixedTypes = [] } = NODE_TYPE_FORMS[node.type] ?? {};
  return (
    <SpaceBetween size="l">
      {(node.outputs ?? []).map(({ key, name, type }) => (
        <FormField key={key} label={`Output type: ${name}`}>
          <DataTypeSelect
            value={type}
            disabled={fixedTypes.includes(name)}
            onChange={(newType) =>
              onChange((current) => ({
                ...current,
                outputs: replaceItem(current.outputs, key, { type: newType }),
              }))
            }
          />
        </FormField>
      ))}
    </SpaceBetween>
  );
}
