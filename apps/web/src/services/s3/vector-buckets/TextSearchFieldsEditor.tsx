import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';

import type { TextSearchFieldInput } from './vector-buckets-types';
import { LANGUAGE_OPTIONS, NEUTRAL_LANGUAGE, toLanguage } from './text-search-fields';

interface TextSearchFieldsEditorProps {
  fields: TextSearchFieldInput[];
  errors: (string | undefined)[];
  onChange: (fields: TextSearchFieldInput[]) => void;
}

/** The full-text search fields of a new vector index. */
export function TextSearchFieldsEditor({ fields, errors, onChange }: TextSearchFieldsEditorProps) {
  function change(position: number, update: Partial<TextSearchFieldInput>): void {
    onChange(fields.map((field, at) => (at === position ? { ...field, ...update } : field)));
  }

  return (
    <AttributeEditor
      items={fields}
      addButtonText="Add full-text search field"
      removeButtonText="Remove"
      empty="No full-text search fields."
      onAddButtonClick={() => onChange([...fields, { metadataKey: '', language: null }])}
      onRemoveButtonClick={({ detail }) =>
        onChange(fields.filter((_, position) => position !== detail.itemIndex))
      }
      definition={[
        {
          label: 'Metadata key',
          errorText: (_, position) => errors[position],
          control: (field, position) => (
            <Input
              value={field.metadataKey}
              ariaLabel={`Metadata key ${position + 1}`}
              placeholder="description"
              onChange={({ detail }) => change(position, { metadataKey: detail.value })}
            />
          ),
        },
        {
          label: 'Language',
          control: (field, position) => (
            <Select
              ariaLabel={`Language ${position + 1}`}
              options={LANGUAGE_OPTIONS}
              selectedOption={
                LANGUAGE_OPTIONS.find(
                  (option) => option.value === (field.language ?? NEUTRAL_LANGUAGE),
                ) ?? null
              }
              onChange={({ detail }) =>
                change(position, { language: toLanguage(detail.selectedOption.value) })
              }
            />
          ),
        },
      ]}
    />
  );
}
