import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

interface EntryListProps<Entry> {
  entries: readonly Entry[];
  onChange: (entries: Entry[]) => void;
  /** What one entry is, for example "skill". */
  noun: string;
  newEntry: Entry;
  maxEntries?: number;
  children: (entry: Entry, index: number, update: (changes: Partial<Entry>) => void) => ReactNode;
}

/** A list in a form whose entries have too many fields for the row of an attribute editor. */
export function EntryList<Entry extends object>({
  entries,
  onChange,
  noun,
  newEntry,
  maxEntries,
  children,
}: EntryListProps<Entry>) {
  function update(index: number, changes: Partial<Entry>): void {
    onChange(
      entries.map((entry, entryIndex) => (entryIndex === index ? { ...entry, ...changes } : entry)),
    );
  }

  return (
    <SpaceBetween size="l">
      {entries.length === 0 && <Box color="text-body-secondary">{`No ${noun}s.`}</Box>}
      {entries.map((entry, index) => (
        <SpaceBetween key={index} size="s">
          <Header
            variant="h3"
            actions={
              <Button
                formAction="none"
                ariaLabel={`Remove ${noun} ${index + 1}`}
                onClick={() => onChange(entries.filter((_entry, other) => other !== index))}
              >
                Remove
              </Button>
            }
          >
            {`${noun.charAt(0).toUpperCase()}${noun.slice(1)} ${index + 1}`}
          </Header>
          {children(entry, index, (changes) => update(index, changes))}
        </SpaceBetween>
      ))}
      <Button
        formAction="none"
        disabled={maxEntries !== undefined && entries.length >= maxEntries}
        disabledReason={`You can add up to ${maxEntries ?? 0} ${noun}s.`}
        onClick={() => onChange([...entries, newEntry])}
      >
        {`Add ${noun}`}
      </Button>
    </SpaceBetween>
  );
}
