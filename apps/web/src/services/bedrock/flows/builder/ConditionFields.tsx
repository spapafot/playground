import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';

import { type DraftCondition, newKey, uniqueName } from './flow-draft';
import { type NodeFieldsProps, replaceItem } from './node-fields';
import { isDefaultCondition } from './node-types';

/** The conditions of a Condition node, in the order in which they are checked. */
export function ConditionFields({ node, errorOf, onChange }: NodeFieldsProps) {
  const conditions = node.conditions ?? [];

  function changeCondition(key: string, changes: Partial<DraftCondition>): void {
    onChange((current) => ({
      ...current,
      conditions: replaceItem(current.conditions, key, changes),
    }));
  }

  function addCondition(): void {
    onChange((current) => {
      const all = current.conditions ?? [];
      const name = uniqueName(
        'Condition',
        all.map((condition) => condition.name),
      );
      return {
        ...current,
        conditions: [
          ...all.filter((condition) => !isDefaultCondition(condition)),
          { key: newKey(), name, expression: '' },
          ...all.filter(isDefaultCondition),
        ],
      };
    });
  }

  return (
    <FormField
      stretch
      label="Conditions"
      description={
        'Compare inputs by their names with ==, !=, >, >=, < and <=, and combine the results with and, or and not. For example: (size > 3) and (kind == "book")'
      }
    >
      <AttributeEditor
        items={conditions}
        addButtonText="Add condition"
        removeButtonText="Remove condition"
        removeButtonAriaLabel={({ name }) => `Remove condition ${name}`}
        isItemRemovable={(condition) => !isDefaultCondition(condition)}
        empty="No conditions"
        definition={[
          {
            label: 'Condition name',
            control: (condition) => (
              <Input
                value={condition.name}
                readOnly={isDefaultCondition(condition)}
                onChange={({ detail }) => changeCondition(condition.key, { name: detail.value })}
              />
            ),
            errorText: ({ key }) => errorOf(key, 'name'),
          },
          {
            label: 'Condition',
            control: (condition) =>
              isDefaultCondition(condition) ? (
                <Box color="text-status-inactive">When no other condition is true</Box>
              ) : (
                <Input
                  value={condition.expression ?? ''}
                  onChange={({ detail }) =>
                    changeCondition(condition.key, { expression: detail.value })
                  }
                />
              ),
            errorText: ({ key }) => errorOf(key, 'expression'),
          },
        ]}
        onAddButtonClick={addCondition}
        onRemoveButtonClick={({ detail }) => {
          const removedKey = conditions[detail.itemIndex]?.key;
          onChange((current) => ({
            ...current,
            conditions: (current.conditions ?? []).filter(({ key }) => key !== removedKey),
          }));
        }}
      />
    </FormField>
  );
}
