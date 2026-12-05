import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';

import type { PublishAttributeType } from '../sns-types';
import {
  ATTRIBUTE_TYPES,
  EMPTY_ATTRIBUTE_ROW,
  MAX_MESSAGE_ATTRIBUTES,
  type PublishAttributeRow,
  type PublishFormErrors,
} from './publish-model';

const TYPE_OPTIONS = ATTRIBUTE_TYPES.map((type) => ({ value: type, label: type }));

interface MessageAttributesEditorProps {
  attributes: PublishAttributeRow[];
  errors: Pick<PublishFormErrors, 'attributeTypes' | 'attributeNames' | 'attributeValues'>;
  onChange: (attributes: PublishAttributeRow[]) => void;
}

/** Type / Name / Value rows as on the console's Publish message page. */
export function MessageAttributesEditor({
  attributes,
  errors,
  onChange,
}: MessageAttributesEditorProps) {
  function changeRow(index: number, changes: Partial<PublishAttributeRow>): void {
    onChange(
      attributes.map((attribute, attributeIndex) =>
        attributeIndex === index ? { ...attribute, ...changes } : attribute,
      ),
    );
  }

  return (
    <AttributeEditor
      items={attributes}
      addButtonText="Add another attribute"
      removeButtonText="Remove"
      empty="No message attributes."
      disableAddButton={attributes.length >= MAX_MESSAGE_ATTRIBUTES}
      definition={[
        {
          label: 'Type',
          control: (attribute, index) => (
            <Select
              ariaLabel={`Attribute type ${index + 1}`}
              placeholder="Select attribute type"
              selectedOption={
                attribute.type ? { value: attribute.type, label: attribute.type } : null
              }
              options={TYPE_OPTIONS}
              onChange={({ detail }) =>
                changeRow(index, { type: detail.selectedOption.value as PublishAttributeType })
              }
            />
          ),
          errorText: (_attribute, index) => errors.attributeTypes[index],
        },
        {
          label: 'Name',
          control: (attribute, index) => (
            <Input
              ariaLabel={`Attribute name ${index + 1}`}
              value={attribute.name}
              placeholder="Enter attribute name"
              onChange={({ detail }) => changeRow(index, { name: detail.value })}
            />
          ),
          errorText: (_attribute, index) => errors.attributeNames[index],
        },
        {
          label: 'Value',
          control: (attribute, index) => (
            <Input
              ariaLabel={`Attribute value ${index + 1}`}
              value={attribute.value}
              placeholder={'value or ["value1", "value2"]'}
              onChange={({ detail }) => changeRow(index, { value: detail.value })}
            />
          ),
          errorText: (_attribute, index) => errors.attributeValues[index],
        },
      ]}
      onAddButtonClick={() => onChange([...attributes, EMPTY_ATTRIBUTE_ROW])}
      onRemoveButtonClick={({ detail }) =>
        onChange(attributes.filter((_attribute, index) => index !== detail.itemIndex))
      }
    />
  );
}
