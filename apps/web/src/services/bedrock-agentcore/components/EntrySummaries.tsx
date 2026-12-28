import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import type { ReactNode } from 'react';

import './entry-summaries.css';

interface EntrySummariesProps<Entry> {
  entries: readonly Entry[];
  /** What one entry is, for example "skill". */
  noun: string;
  onRemove: (index: number) => void;
  errorText: (index: number) => string | undefined;
  /** What the form shows of an entry. Its fields are in a side panel. */
  children: (entry: Entry) => ReactNode;
}

/** What was added to a form in a side panel, each with a button that takes it away again. */
export function EntrySummaries<Entry>({
  entries,
  noun,
  onRemove,
  errorText,
  children,
}: EntrySummariesProps<Entry>) {
  return (
    <ul className="entry-summaries" aria-label={`Added ${noun}s`}>
      {entries.map((entry, index) => (
        <li key={index} className="entry-summaries__entry">
          <div className="entry-summaries__text">
            <FormField errorText={errorText(index)} stretch>
              {children(entry)}
            </FormField>
          </div>
          <Button
            formAction="none"
            iconName="remove"
            ariaLabel={`Remove ${noun} ${index + 1}`}
            onClick={() => onRemove(index)}
          />
        </li>
      ))}
    </ul>
  );
}
