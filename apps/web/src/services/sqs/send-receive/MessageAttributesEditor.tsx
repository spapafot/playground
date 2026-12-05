import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';

import {
  MAX_MESSAGE_ATTRIBUTES,
  type MessageAttributeRow,
  type MessageAttributeType,
} from './send-message-model';

const ATTRIBUTE_TYPES: MessageAttributeType[] = ['String', 'Number'];
const NEW_ATTRIBUTE: MessageAttributeRow = { name: '', type: 'String', customType: '', value: '' };

interface MessageAttributesEditorProps {
  attributes: MessageAttributeRow[];
  /** Errors per row, by row index. */
  nameErrors: Record<number, string>;
  valueErrors: Record<number, string>;
  onChange: (attributes: MessageAttributeRow[]) => void;
}

export function MessageAttributesEditor({
  attributes,
  nameErrors,
  valueErrors,
  onChange,
}: MessageAttributesEditorProps) {
  function changeRow(index: number, changes: Partial<MessageAttributeRow>): void {
    onChange(
      attributes.map((attribute, attributeIndex) =>
        attributeIndex === index ? { ...attribute, ...changes } : attribute,
      ),
    );
  }

  return (
    <AttributeEditor
      items={attributes}
      addButtonText="Add new attribute"
      removeButtonText="Remove"
      empty="No message attributes defined for this message."
      additionalInfo={`You can add up to ${MAX_MESSAGE_ATTRIBUTES} message attributes.`}
      disableAddButton={attributes.length >= MAX_MESSAGE_ATTRIBUTES}
      definition={[
        {
          label: 'Name',
          control: (attribute, index) => (
            <Input
              value={attribute.name}
              placeholder="Enter name"
              onChange={({ detail }) => changeRow(index, { name: detail.value })}
            />
          ),
          errorText: (_attribute, index) => nameErrors[index],
        },
        {
          label: 'Type',
          control: (attribute, index) => (
            <Select
              ariaLabel="Attribute type"
              selectedOption={{ value: attribute.type, label: attribute.type }}
              options={ATTRIBUTE_TYPES.map((type) => ({ value: type, label: type }))}
              onChange={({ detail }) =>
                changeRow(index, { type: detail.selectedOption.value as MessageAttributeType })
              }
            />
          ),
        },
        {
          label: (
            <>
              Custom type - <i>optional</i>
            </>
          ),
          control: (attribute, index) => (
            <Input
              value={attribute.customType}
              placeholder="Enter custom type"
              onChange={({ detail }) => changeRow(index, { customType: detail.value })}
            />
          ),
        },
        {
          label: 'Value',
          control: (attribute, index) => (
            <Input
              value={attribute.value}
              placeholder="Enter value"
              onChange={({ detail }) => changeRow(index, { value: detail.value })}
            />
          ),
          errorText: (_attribute, index) => valueErrors[index],
        },
      ]}
      onAddButtonClick={() => onChange([...attributes, NEW_ATTRIBUTE])}
      onRemoveButtonClick={({ detail }) =>
        onChange(attributes.filter((_attribute, index) => index !== detail.itemIndex))
      }
    />
  );
}
