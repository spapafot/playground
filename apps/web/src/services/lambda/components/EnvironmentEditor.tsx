import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';

const ENVIRONMENT_KEY_PATTERN = /^[a-zA-Z]\w*$/;

export interface EnvironmentRow {
  key: string;
  value: string;
}

export function toEnvironmentRows(environment: Readonly<Record<string, string>>): EnvironmentRow[] {
  return Object.entries(environment).map(([key, value]) => ({ key, value }));
}

export function toEnvironmentMap(rows: readonly EnvironmentRow[]): Record<string, string> {
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

export function validateEnvironment(rows: readonly EnvironmentRow[]): string | undefined {
  const keys = rows.map((row) => row.key);
  if (keys.some((key) => !ENVIRONMENT_KEY_PATTERN.test(key))) {
    return 'Keys start with a letter and use letters, numbers and underscores.';
  }
  return new Set(keys).size === keys.length ? undefined : 'Every key must be unique.';
}

interface EnvironmentEditorProps {
  rows: EnvironmentRow[];
  onChange: (rows: EnvironmentRow[]) => void;
}

/** Environment variables of a Web Function revision or a MicroVM image. */
export function EnvironmentEditor({ rows, onChange }: EnvironmentEditorProps) {
  const update = (index: number, changes: Partial<EnvironmentRow>) =>
    onChange(rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...changes } : row)));
  return (
    <AttributeEditor<EnvironmentRow>
      items={rows}
      addButtonText="Add environment variable"
      removeButtonText="Remove"
      empty="No environment variables."
      onAddButtonClick={() => onChange([...rows, { key: '', value: '' }])}
      onRemoveButtonClick={({ detail }) =>
        onChange(rows.filter((_row, index) => index !== detail.itemIndex))
      }
      definition={[
        {
          label: 'Key',
          control: (row, index) => (
            <Input
              value={row.key}
              ariaLabel={`Key ${index + 1}`}
              onChange={({ detail }) => update(index, { key: detail.value })}
            />
          ),
        },
        {
          label: 'Value',
          control: (row, index) => (
            <Input
              value={row.value}
              ariaLabel={`Value ${index + 1}`}
              onChange={({ detail }) => update(index, { value: detail.value })}
            />
          ),
        },
      ]}
    />
  );
}
