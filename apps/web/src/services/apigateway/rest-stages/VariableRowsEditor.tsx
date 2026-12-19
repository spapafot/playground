import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';

import type { VariableRow, VariableRowErrors } from './stage-form-model';

interface VariableRowsEditorProps {
  rows: VariableRow[];
  /** Shown once the form was submitted; one entry per row. */
  errors: VariableRowErrors[];
  onChange: (rows: VariableRow[]) => void;
  addLabel: string;
  empty: string;
}

/** Name and value rows for stage variables and their canary overrides. */
export function VariableRowsEditor({
  rows,
  errors,
  onChange,
  addLabel,
  empty,
}: VariableRowsEditorProps) {
  function update(index: number, changes: Partial<VariableRow>): void {
    onChange(rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...changes } : row)));
  }

  return (
    <AttributeEditor
      items={rows}
      addButtonText={addLabel}
      removeButtonText="Remove"
      empty={empty}
      onAddButtonClick={() => onChange([...rows, { name: '', value: '' }])}
      onRemoveButtonClick={({ detail }) =>
        onChange(rows.filter((_row, index) => index !== detail.itemIndex))
      }
      definition={[
        {
          label: 'Name',
          control: (row, index) => (
            <Input
              value={row.name}
              ariaLabel={`Name ${index + 1}`}
              placeholder="color"
              onChange={({ detail }) => update(index, { name: detail.value })}
            />
          ),
          errorText: (_row, index) => errors[index]?.name,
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
          errorText: (_row, index) => errors[index]?.value,
        },
      ]}
    />
  );
}
