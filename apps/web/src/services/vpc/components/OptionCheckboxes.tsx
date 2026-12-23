import Checkbox from '@cloudscape-design/components/checkbox';
import SpaceBetween from '@cloudscape-design/components/space-between';

export interface OptionItem<Key extends string> {
  key: Key;
  label: string;
  description: string;
}

interface OptionCheckboxesProps<Key extends string> {
  options: ReadonlyArray<OptionItem<Key>>;
  values: Readonly<Record<Key, boolean>>;
  onChange: (key: Key, isEnabled: boolean) => void;
}

/** The on/off options of a resource, one checkbox each. */
export function OptionCheckboxes<Key extends string>({
  options,
  values,
  onChange,
}: OptionCheckboxesProps<Key>) {
  return (
    <SpaceBetween size="s">
      {options.map(({ key, label, description }) => (
        <Checkbox
          key={key}
          checked={values[key]}
          description={description}
          onChange={({ detail }) => onChange(key, detail.checked)}
        >
          {label}
        </Checkbox>
      ))}
    </SpaceBetween>
  );
}
