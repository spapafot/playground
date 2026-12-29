import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import './kind-entries.css';

/** One row of a list: what the text is, for example an ARN, and the text. */
export interface KindEntry<Kind extends string> {
  kind: Kind;
  text: string;
}

interface KindEntriesProps<Kind extends string> {
  entries: readonly KindEntry<Kind>[];
  onChange: (entries: KindEntry<Kind>[]) => void;
  kindLabels: Readonly<Record<Kind, string>>;
  newEntry: KindEntry<Kind>;
  /** What one entry is, for example "gateway". */
  noun: string;
  maxEntries: number;
  /** Under the button, for example "Add up to 9 more gateways". */
  remainingText: (remaining: number) => string;
  /** Without it, the last row cannot be removed. */
  canBeEmpty?: boolean;
  errorText?: string | null;
  children: (entry: KindEntry<Kind>, index: number, onText: (text: string) => void) => ReactNode;
}

/** Rows of a kind and a text with a bin, as the ports and the gateways of an agent. */
export function KindEntries<Kind extends string>({
  entries,
  onChange,
  kindLabels,
  newEntry,
  noun,
  maxEntries,
  remainingText,
  canBeEmpty = false,
  errorText,
  children,
}: KindEntriesProps<Kind>) {
  const remaining = Math.max(0, maxEntries - entries.length);

  function update(index: number, changes: Partial<KindEntry<Kind>>): void {
    onChange(entries.map((entry, other) => (other === index ? { ...entry, ...changes } : entry)));
  }

  return (
    <FormField errorText={errorText} stretch>
      <SpaceBetween size="xs">
        {entries.map((entry, index) => (
          <div key={index} className="kind-entry">
            <div className="kind-entry__kind">
              <Select
                ariaLabel={`Kind of ${noun} ${index + 1}`}
                selectedOption={{ value: entry.kind, label: kindLabels[entry.kind] }}
                options={(Object.keys(kindLabels) as Kind[]).map((kind) => ({
                  value: kind,
                  label: kindLabels[kind],
                }))}
                onChange={({ detail }) =>
                  update(index, { kind: detail.selectedOption.value as Kind })
                }
              />
            </div>
            <div className="kind-entry__text">
              {children(entry, index, (text) => update(index, { text }))}
            </div>
            <Button
              formAction="none"
              iconName="remove"
              ariaLabel={`Remove ${noun} ${index + 1}`}
              disabled={!canBeEmpty && entries.length === 1}
              onClick={() => onChange(entries.filter((_entry, other) => other !== index))}
            />
          </div>
        ))}
        <Button
          formAction="none"
          iconName="add-plus"
          disabled={remaining === 0}
          onClick={() => onChange([...entries, newEntry])}
        >
          {`Add ${noun}`}
        </Button>
        <Box color="text-body-secondary" fontSize="body-s">
          {remainingText(remaining)}
        </Box>
      </SpaceBetween>
    </FormField>
  );
}
