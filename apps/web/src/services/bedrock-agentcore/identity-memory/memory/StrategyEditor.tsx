import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';

import { STRATEGY_TYPE_LABELS } from '../identity-memory-format';
import type { MemoryStrategyType } from '../identity-memory-types';
import {
  changeRowType,
  newStrategyRow,
  STRATEGY_TYPE_OPTIONS,
  type StrategyRow,
  type StrategyRowErrors,
} from './memory-form';

interface StrategyEditorProps {
  rows: readonly StrategyRow[];
  onChange: (rows: StrategyRow[]) => void;
  /** Shown once the form was submitted, by row key. */
  errors: Record<string, StrategyRowErrors> | null;
}

/** Built without a capture: the long-term memory strategies of the Create and Edit memory forms. */
export function StrategyEditor({ rows, onChange, errors }: StrategyEditorProps) {
  function update(key: string, changes: Partial<StrategyRow>): void {
    onChange(rows.map((row) => (row.key === key ? { ...row, ...changes } : row)));
  }

  return (
    <AttributeEditor
      items={[...rows]}
      addButtonText="Add strategy"
      removeButtonText="Remove"
      empty="No strategies. The memory stores short-term events only."
      onAddButtonClick={() => onChange([...rows, newStrategyRow('SEMANTIC', rows)])}
      onRemoveButtonClick={({ detail }) =>
        onChange(rows.filter((_row, index) => index !== detail.itemIndex))
      }
      definition={[
        {
          label: 'Strategy type',
          control: (row) =>
            row.existingId ? (
              <Input value={STRATEGY_TYPE_LABELS[row.type]} readOnly ariaLabel="Strategy type" />
            ) : (
              <Select
                ariaLabel="Strategy type"
                selectedOption={
                  STRATEGY_TYPE_OPTIONS.find((option) => option.value === row.type) ?? null
                }
                options={STRATEGY_TYPE_OPTIONS}
                onChange={({ detail }) =>
                  onChange(
                    rows.map((other) =>
                      other.key === row.key
                        ? changeRowType(
                            row,
                            detail.selectedOption.value as MemoryStrategyType,
                            rows,
                          )
                        : other,
                    ),
                  )
                }
              />
            ),
        },
        {
          label: 'Strategy name',
          errorText: (row) => errors?.[row.key]?.name,
          control: (row) => (
            <Input
              value={row.name}
              readOnly={Boolean(row.existingId)}
              ariaLabel="Strategy name"
              invalid={Boolean(errors?.[row.key]?.name)}
              onChange={({ detail }) => update(row.key, { name: detail.value })}
            />
          ),
        },
        {
          label: 'Namespace',
          errorText: (row) => errors?.[row.key]?.namespaces,
          control: (row) => (
            <Input
              value={row.namespaces}
              ariaLabel="Namespace"
              invalid={Boolean(errors?.[row.key]?.namespaces)}
              onChange={({ detail }) => update(row.key, { namespaces: detail.value })}
            />
          ),
        },
        {
          label: (
            <>
              Description - <i>optional</i>
            </>
          ),
          errorText: (row) => errors?.[row.key]?.description,
          control: (row) => (
            <Input
              value={row.description}
              ariaLabel="Strategy description"
              invalid={Boolean(errors?.[row.key]?.description)}
              onChange={({ detail }) => update(row.key, { description: detail.value })}
            />
          ),
        },
      ]}
    />
  );
}
