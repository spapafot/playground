import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';

import { MAX_TAG_COUNT, type TagDraft } from '../utils/tags';

interface TagsEditorProps {
  tags: TagDraft[];
  onChange: (tags: TagDraft[]) => void;
  /** Error under the key of a row, by row index; validateTags output fits as is. */
  keyErrors?: Readonly<Record<number, string | null | undefined>>;
  maxTags?: number;
  empty?: string;
  /** Replaces the hint under "Add new tag" where a console words it differently. */
  additionalInfo?: (remainingTags: number) => string;
  /** The add button's text where a console words it differently, for example "Add". */
  addButtonText?: string;
}

/** Key / Value rows with the console's "Add new tag" and "Remove" buttons, for a Tags container. */
export function TagsEditor({
  tags,
  onChange,
  keyErrors = {},
  maxTags = MAX_TAG_COUNT,
  empty = 'No tags associated with the resource.',
  additionalInfo,
  addButtonText = 'Add new tag',
}: TagsEditorProps) {
  const remainingTags = maxTags - tags.length;

  function updateTag(index: number, changes: Partial<TagDraft>): void {
    onChange(tags.map((tag, tagIndex) => (tagIndex === index ? { ...tag, ...changes } : tag)));
  }

  return (
    <AttributeEditor
      items={tags}
      addButtonText={addButtonText}
      removeButtonText="Remove"
      disableAddButton={remainingTags <= 0}
      additionalInfo={
        additionalInfo?.(remainingTags) ??
        `You can add ${remainingTags} more tag${remainingTags === 1 ? '' : 's'}.`
      }
      empty={empty}
      definition={[
        {
          label: 'Key',
          control: (tag, index) => (
            <Input
              value={tag.key}
              placeholder="Enter key"
              onChange={({ detail }) => updateTag(index, { key: detail.value })}
            />
          ),
          errorText: (_tag, index) => keyErrors[index],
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
              onChange={({ detail }) => updateTag(index, { value: detail.value })}
            />
          ),
        },
      ]}
      onAddButtonClick={() => onChange([...tags, { key: '', value: '' }])}
      onRemoveButtonClick={({ detail }) =>
        onChange(tags.filter((_tag, index) => index !== detail.itemIndex))
      }
    />
  );
}
