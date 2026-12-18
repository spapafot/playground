import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';

import { OptionalLabel } from './OptionalLabel';

interface KeyValue {
  key: string;
  value: string;
}

interface KeyValueEditorProps<Entry extends KeyValue> {
  label: string;
  description?: string;
  addButtonText: string;
  entries: Entry[];
  createEntry: () => Entry;
  errorText?: string;
  onChange: (entries: Entry[]) => void;
}

/** Optional Name / Value rows, such as the headers of a request. */
export function KeyValueEditor<Entry extends KeyValue>({
  label,
  description,
  addButtonText,
  entries,
  createEntry,
  errorText,
  onChange,
}: KeyValueEditorProps<Entry>) {
  function update(index: number, changes: Partial<KeyValue>): void {
    onChange(
      entries.map((entry, entryIndex) => (entryIndex === index ? { ...entry, ...changes } : entry)),
    );
  }

  return (
    <FormField
      label={<OptionalLabel>{label}</OptionalLabel>}
      description={description}
      errorText={errorText}
      stretch
    >
      <AttributeEditor
        items={entries}
        addButtonText={addButtonText}
        removeButtonText="Remove"
        empty={`No ${label.toLowerCase()}.`}
        definition={[
          {
            label: 'Name',
            control: ({ key }, index) => (
              <Input
                value={key}
                ariaLabel={`${label}: name ${index + 1}`}
                onChange={({ detail }) => update(index, { key: detail.value })}
              />
            ),
          },
          {
            label: 'Value',
            control: ({ value }, index) => (
              <Input
                value={value}
                ariaLabel={`${label}: value ${index + 1}`}
                onChange={({ detail }) => update(index, { value: detail.value })}
              />
            ),
          },
        ]}
        onAddButtonClick={() => onChange([...entries, createEntry()])}
        onRemoveButtonClick={({ detail }) =>
          onChange(entries.filter((_entry, index) => index !== detail.itemIndex))
        }
      />
    </FormField>
  );
}
