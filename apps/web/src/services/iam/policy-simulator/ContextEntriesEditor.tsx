import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';

import { CONTEXT_KEY_TYPES, type ContextKeyType } from './policy-simulator-api';
import type { ContextEntryValues, SimulatorErrors } from './policy-simulator-model';

const TYPE_OPTIONS = CONTEXT_KEY_TYPES.map((type) => ({ label: type, value: type }));

interface ContextEntriesEditorProps {
  entries: ContextEntryValues[];
  onChange: (entries: ContextEntryValues[]) => void;
  errors?: SimulatorErrors['contextEntries'];
}

/** Rows of condition key, value type and values for the simulation's request context. */
export function ContextEntriesEditor({ entries, onChange, errors }: ContextEntriesEditorProps) {
  function update(index: number, change: Partial<ContextEntryValues>) {
    onChange(
      entries.map((entry, position) => (position === index ? { ...entry, ...change } : entry)),
    );
  }
  return (
    <AttributeEditor
      items={entries}
      onAddButtonClick={() => onChange([...entries, { key: '', type: 'string', values: '' }])}
      onRemoveButtonClick={({ detail }) =>
        onChange(entries.filter((_entry, index) => index !== detail.itemIndex))
      }
      addButtonText="Add context key"
      removeButtonText="Remove"
      empty="No context keys."
      definition={[
        {
          label: 'Key',
          control: (entry, index) => (
            <Input
              value={entry.key}
              onChange={({ detail }) => update(index, { key: detail.value })}
              placeholder="aws:SourceIp"
              ariaLabel={`Context key ${index + 1}`}
            />
          ),
          errorText: (_entry, index) => errors?.[index]?.key,
        },
        {
          label: 'Type',
          control: (entry, index) => (
            <Select
              selectedOption={{ label: entry.type, value: entry.type }}
              onChange={({ detail }) =>
                update(index, { type: detail.selectedOption.value as ContextKeyType })
              }
              options={TYPE_OPTIONS}
              ariaLabel={`Type of context key ${index + 1}`}
            />
          ),
        },
        {
          label: 'Values',
          info: undefined,
          control: (entry, index) => (
            <Input
              value={entry.values}
              onChange={({ detail }) => update(index, { values: detail.value })}
              placeholder={entry.type.endsWith('List') ? 'value1, value2' : 'value'}
              ariaLabel={`Values of context key ${index + 1}`}
            />
          ),
          errorText: (_entry, index) => errors?.[index]?.values,
          constraintText: (entry) =>
            entry.type.endsWith('List') ? 'Separate values with commas.' : undefined,
        },
      ]}
    />
  );
}
