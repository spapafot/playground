import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import Input from '@cloudscape-design/components/input';

import { MAX_TAG_COUNT } from '../../../utils/tags';
import { canAddTag, type TagErrors, type WizardTag } from './wizard/asg-wizard-model';

interface GroupTagsEditorProps {
  tags: WizardTag[];
  errors: TagErrors;
  onChange: (tags: WizardTag[]) => void;
}

/** Tags of a group, each optionally copied to the instances it launches. */
export function GroupTagsEditor({ tags, errors, onChange }: GroupTagsEditorProps) {
  const remaining = MAX_TAG_COUNT - tags.length;

  function update(index: number, changes: Partial<WizardTag>): void {
    onChange(tags.map((tag, tagIndex) => (tagIndex === index ? { ...tag, ...changes } : tag)));
  }

  return (
    <AttributeEditor
      items={tags}
      addButtonText="Add tag"
      removeButtonText="Remove"
      disableAddButton={!canAddTag(tags)}
      additionalInfo={`You can add up to ${remaining} more tag${remaining === 1 ? '' : 's'}.`}
      empty="No tags associated with the resource."
      definition={[
        {
          label: 'Key',
          control: (tag, index) => (
            <Input
              value={tag.key}
              placeholder="Enter key"
              onChange={({ detail }) => update(index, { key: detail.value })}
            />
          ),
          errorText: (_tag, index) => errors.keys[index],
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
              onChange={({ detail }) => update(index, { value: detail.value })}
            />
          ),
          errorText: (_tag, index) => errors.values[index],
        },
        {
          label: 'Tag new instances',
          control: (tag, index) => (
            <Checkbox
              checked={tag.propagateAtLaunch}
              onChange={({ detail }) => update(index, { propagateAtLaunch: detail.checked })}
            />
          ),
        },
      ]}
      onAddButtonClick={() => onChange([...tags, { key: '', value: '', propagateAtLaunch: true }])}
      onRemoveButtonClick={({ detail }) =>
        onChange(tags.filter((_tag, index) => index !== detail.itemIndex))
      }
    />
  );
}
