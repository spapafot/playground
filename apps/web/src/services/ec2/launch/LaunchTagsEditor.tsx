import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';

import type { LaunchTagResourceType } from '../launch-templates/launch-templates-types';
import type { LaunchTagDraft } from './launch-draft';

const MAX_TAGS = 50;

const RESOURCE_TYPE_OPTIONS: Array<MultiselectProps.Option & { value: LaunchTagResourceType }> = [
  { value: 'instance', label: 'Instances' },
  { value: 'volume', label: 'Volumes' },
  { value: 'network-interface', label: 'Network interfaces' },
];

interface LaunchTagsEditorProps {
  tags: LaunchTagDraft[];
  onChange: (tags: LaunchTagDraft[]) => void;
  keyErrors?: ReadonlyArray<string | null>;
  empty: string;
}

/** Key, Value and Resource types rows: the launch form's tags go to instances, volumes or ENIs. */
export function LaunchTagsEditor({ tags, onChange, keyErrors = [], empty }: LaunchTagsEditorProps) {
  const remaining = MAX_TAGS - tags.length;

  function update(index: number, changes: Partial<LaunchTagDraft>): void {
    onChange(tags.map((tag, tagIndex) => (tagIndex === index ? { ...tag, ...changes } : tag)));
  }

  return (
    <AttributeEditor
      items={tags}
      addButtonText="Add new tag"
      removeButtonText="Remove"
      disableAddButton={remaining <= 0}
      additionalInfo={`You can add up to ${remaining} more tags.`}
      empty={empty}
      definition={[
        {
          label: 'Key',
          control: (tag, index) => (
            <Input
              value={tag.key}
              placeholder="Enter key"
              ariaLabel={`Tag ${index + 1} key`}
              onChange={({ detail }) => update(index, { key: detail.value })}
            />
          ),
          errorText: (_tag, index) => keyErrors[index] ?? undefined,
        },
        {
          label: (
            <>
              Value - <i>optional</i>
            </>
          ),
          control: (tag, index) => (
            <Input
              value={tag.value}
              placeholder="Enter value"
              ariaLabel={`Tag ${index + 1} value`}
              onChange={({ detail }) => update(index, { value: detail.value })}
            />
          ),
        },
        {
          label: 'Resource types',
          control: (tag, index) => (
            <Multiselect
              ariaLabel={`Tag ${index + 1} resource types`}
              placeholder="Select resource types"
              options={RESOURCE_TYPE_OPTIONS}
              selectedOptions={RESOURCE_TYPE_OPTIONS.filter((option) =>
                tag.resourceTypes.includes(option.value),
              )}
              onChange={({ detail }) =>
                update(index, {
                  resourceTypes: detail.selectedOptions.map(
                    (option) => option.value as LaunchTagResourceType,
                  ),
                })
              }
            />
          ),
        },
      ]}
      onAddButtonClick={() =>
        onChange([...tags, { key: '', value: '', resourceTypes: ['instance'] }])
      }
      onRemoveButtonClick={({ detail }) =>
        onChange(tags.filter((_tag, index) => index !== detail.itemIndex))
      }
    />
  );
}
