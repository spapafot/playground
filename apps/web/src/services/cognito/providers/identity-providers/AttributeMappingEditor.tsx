import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';

import type { ProviderType } from '../providers-types';
import {
  type AttributeMappingRow,
  type ProviderFormErrors,
  USERNAME_ATTRIBUTE,
} from './identity-provider-form';
import { providerAttributeLabel } from './provider-options';

interface MappingItem {
  row: AttributeMappingRow;
  /** The username mapping Cognito keeps: shown, but neither editable nor removable. */
  isFixed: boolean;
  /** Position in the editable rows; -1 for the fixed row. */
  index: number;
}

interface AttributeMappingEditorProps {
  providerType: ProviderType;
  mappings: AttributeMappingRow[];
  usernameMapping: string | null;
  /** User pool attributes the rows can choose from. */
  attributes: string[];
  attributesLoading: boolean;
  errors: ProviderFormErrors['mappings'];
  onChange: (mappings: AttributeMappingRow[]) => void;
}

function toOption(attribute: string): SelectProps.Option {
  return { value: attribute, label: attribute };
}

export function AttributeMappingEditor({
  providerType,
  mappings,
  usernameMapping,
  attributes,
  attributesLoading,
  errors,
  onChange,
}: AttributeMappingEditorProps) {
  const attributeLabel = providerAttributeLabel(providerType);
  const fixedItems: MappingItem[] =
    usernameMapping === null
      ? []
      : [
          {
            row: { userPoolAttribute: USERNAME_ATTRIBUTE, providerAttribute: usernameMapping },
            isFixed: true,
            index: -1,
          },
        ];
  const items: MappingItem[] = [
    ...fixedItems,
    ...mappings.map((row, index) => ({ row, isFixed: false, index })),
  ];

  function changeRow(index: number, changes: Partial<AttributeMappingRow>): void {
    onChange(mappings.map((row, current) => (current === index ? { ...row, ...changes } : row)));
  }

  function optionsFor(index: number): SelectProps.Option[] {
    // Each attribute can be mapped once, so the other rows' choices are not offered again
    const taken = new Set(
      mappings.filter((_row, current) => current !== index).map((row) => row.userPoolAttribute),
    );
    return attributes.filter((attribute) => !taken.has(attribute)).map(toOption);
  }

  return (
    <AttributeEditor<MappingItem>
      items={items}
      definition={[
        {
          label: 'User pool attribute',
          control: (item) =>
            item.isFixed ? (
              <Input value={item.row.userPoolAttribute} readOnly ariaLabel="User pool attribute" />
            ) : (
              <Select
                selectedOption={
                  item.row.userPoolAttribute ? toOption(item.row.userPoolAttribute) : null
                }
                options={optionsFor(item.index)}
                placeholder="Choose an attribute"
                filteringType="auto"
                statusType={attributesLoading ? 'loading' : 'finished'}
                loadingText="Loading attributes"
                empty="No more attributes"
                ariaLabel={`User pool attribute ${item.index + 1}`}
                invalid={Boolean(errors[item.index]?.userPoolAttribute)}
                onChange={({ detail }) =>
                  changeRow(item.index, { userPoolAttribute: detail.selectedOption.value ?? '' })
                }
              />
            ),
          errorText: (item) => (item.isFixed ? undefined : errors[item.index]?.userPoolAttribute),
        },
        {
          label: attributeLabel,
          control: (item) =>
            item.isFixed ? (
              <Input value={item.row.providerAttribute} readOnly ariaLabel={attributeLabel} />
            ) : (
              <Input
                value={item.row.providerAttribute}
                placeholder="Enter an attribute name"
                ariaLabel={`${attributeLabel} ${item.index + 1}`}
                invalid={Boolean(errors[item.index]?.providerAttribute)}
                onChange={({ detail }) =>
                  changeRow(item.index, { providerAttribute: detail.value })
                }
              />
            ),
          errorText: (item) => (item.isFixed ? undefined : errors[item.index]?.providerAttribute),
        },
      ]}
      isItemRemovable={(item) => !item.isFixed}
      addButtonText="Add another attribute"
      removeButtonText="Remove"
      empty="No attribute mappings"
      additionalInfo={
        usernameMapping === null
          ? undefined
          : 'Cognito maps the user name itself; that mapping cannot be removed.'
      }
      onAddButtonClick={() =>
        onChange([...mappings, { userPoolAttribute: '', providerAttribute: '' }])
      }
      onRemoveButtonClick={({ detail }) => {
        const removed = items[detail.itemIndex];
        if (!removed || removed.isFixed) return;
        onChange(mappings.filter((_row, index) => index !== removed.index));
      }}
    />
  );
}
