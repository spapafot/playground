import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';

import { OptionalLabel } from '../components/OptionalLabel';
import {
  createParameterDraft,
  PARAMETER_LOCATION_LABELS,
  PARAMETER_LOCATIONS,
  type ParameterDraft,
  type ParameterLocation,
} from './connection-form-model';

const LOCATION_OPTIONS = PARAMETER_LOCATIONS.map((location) => ({
  value: location,
  label: PARAMETER_LOCATION_LABELS[location],
}));

interface ConnectionParametersEditorProps {
  label: string;
  description: string;
  entries: ParameterDraft[];
  errorText?: string;
  onChange: (entries: ParameterDraft[]) => void;
}

/** Headers, query strings and body fields, each with a value that may be kept secret. */
export function ConnectionParametersEditor({
  label,
  description,
  entries,
  errorText,
  onChange,
}: ConnectionParametersEditorProps) {
  function update(index: number, changes: Partial<ParameterDraft>): void {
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
        addButtonText="Add parameter"
        removeButtonText="Remove"
        empty="No parameters."
        definition={[
          {
            label: 'Parameter',
            control: ({ location }, index) => (
              <Select
                selectedOption={{ value: location, label: PARAMETER_LOCATION_LABELS[location] }}
                options={LOCATION_OPTIONS}
                ariaLabel={`${label}: parameter ${index + 1}`}
                onChange={({ detail }) =>
                  update(index, { location: detail.selectedOption.value as ParameterLocation })
                }
              />
            ),
          },
          {
            label: 'Key',
            control: ({ key }, index) => (
              <Input
                value={key}
                ariaLabel={`${label}: key ${index + 1}`}
                onChange={({ detail }) => update(index, { key: detail.value })}
              />
            ),
          },
          {
            label: 'Value',
            control: ({ value, isSecret }, index) => (
              <Input
                value={value}
                type={isSecret ? 'password' : 'text'}
                ariaLabel={`${label}: value ${index + 1}`}
                onChange={({ detail }) => update(index, { value: detail.value })}
              />
            ),
          },
          {
            label: 'Value is secret',
            control: ({ isSecret }, index) => (
              <Checkbox
                checked={isSecret}
                onChange={({ detail }) => update(index, { isSecret: detail.checked })}
              />
            ),
          },
        ]}
        onAddButtonClick={() => onChange([...entries, createParameterDraft()])}
        onRemoveButtonClick={({ detail }) =>
          onChange(entries.filter((_entry, index) => index !== detail.itemIndex))
        }
      />
    </FormField>
  );
}
