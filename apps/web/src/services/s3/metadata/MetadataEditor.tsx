import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';

import {
  EXPIRES_HEADER,
  getMetadataErrors,
  METADATA_TYPE_LABELS,
  NEW_METADATA,
  SYSTEM_METADATA_KEYS,
  USER_METADATA_PREFIX,
  type MetadataDraft,
  type MetadataType,
} from './metadata-draft';

const TYPE_OPTIONS = Object.entries(METADATA_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

interface MetadataEditorProps {
  metadata: MetadataDraft[];
  onChange: (metadata: MetadataDraft[]) => void;
  /** Off until the form was submitted once. */
  showErrors: boolean;
}

/** Type, key and value rows with the console's "Add metadata" and "Remove" buttons. */
export function MetadataEditor({ metadata, onChange, showErrors }: MetadataEditorProps) {
  const errors = showErrors ? getMetadataErrors(metadata) : [];

  function update(index: number, change: Partial<MetadataDraft>): void {
    onChange(
      metadata.map((draft, position) => (position === index ? { ...draft, ...change } : draft)),
    );
  }

  return (
    <AttributeEditor
      items={metadata}
      addButtonText="Add metadata"
      removeButtonText="Remove"
      empty="No metadata associated with this resource."
      onAddButtonClick={() => onChange([...metadata, NEW_METADATA])}
      onRemoveButtonClick={({ detail }) =>
        onChange(metadata.filter((_draft, index) => index !== detail.itemIndex))
      }
      definition={[
        {
          label: 'Type',
          control: (draft, index) => (
            <Select
              selectedOption={TYPE_OPTIONS.find((option) => option.value === draft.type) ?? null}
              options={TYPE_OPTIONS}
              ariaLabel={`Type of metadata ${index + 1}`}
              onChange={({ detail }) =>
                update(index, { type: detail.selectedOption.value as MetadataType, key: '' })
              }
            />
          ),
        },
        {
          label: 'Key',
          control: (draft, index) =>
            draft.type === 'system' ? (
              <Select
                selectedOption={draft.key ? { value: draft.key, label: draft.key } : null}
                options={SYSTEM_METADATA_KEYS.map((key) => ({ value: key, label: key }))}
                placeholder="Choose a key"
                ariaLabel={`Key of metadata ${index + 1}`}
                onChange={({ detail }) => update(index, { key: detail.selectedOption.value ?? '' })}
              />
            ) : (
              <Input
                value={draft.key}
                placeholder={`${USER_METADATA_PREFIX}key`}
                ariaLabel={`Key of metadata ${index + 1}`}
                onChange={({ detail }) => update(index, { key: detail.value })}
              />
            ),
          errorText: (_draft, index) => errors[index]?.key,
        },
        {
          label: 'Value',
          control: (draft, index) => (
            <Input
              value={draft.value}
              placeholder={
                draft.key === EXPIRES_HEADER ? 'Fri, 18 Dec 2026 10:00:00 GMT' : 'Enter value'
              }
              ariaLabel={`Value of metadata ${index + 1}`}
              onChange={({ detail }) => update(index, { value: detail.value })}
            />
          ),
          errorText: (_draft, index) => errors[index]?.value,
        },
      ]}
    />
  );
}
