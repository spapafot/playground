import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { TextListEditor } from '../components/TextListEditor';
import { type SetErrors, toEntries } from './set-draft';
import type { SetKind } from './set-kinds';

const BULK_ROWS = 10;
const WRONG_ENTRIES_SHOWN = 3;
/** A field for each of thousands of addresses would stop the browser. */
const MAX_SINGLE_FIELDS = 200;

export type EntryMode = 'individual' | 'bulk';

export function initialEntryMode(entries: readonly string[]): EntryMode {
  return entries.length > MAX_SINGLE_FIELDS ? 'bulk' : 'individual';
}

interface EntryModeControlProps {
  kind: SetKind;
  mode: EntryMode;
  entries: readonly string[];
  onChange: (mode: EntryMode) => void;
}

/** One field for each entry, or all of them as lines of one text. */
export function EntryModeControl({ kind, mode, entries, onChange }: EntryModeControlProps) {
  return (
    <SegmentedControl
      label="Way to enter"
      selectedId={mode}
      options={[
        {
          id: 'individual',
          text: 'Individual',
          iconName: 'edit',
          disabled: mode === 'bulk' && toEntries(kind, entries).length > MAX_SINGLE_FIELDS,
          disabledReason: `Only for up to ${MAX_SINGLE_FIELDS} entries.`,
        },
        {
          id: 'bulk',
          text: 'Bulk',
          iconName: 'file',
          // One of them would become two
          disabled: entries.some((entry) => entry.includes('\n')),
          disabledReason: 'An entry has a line break.',
        },
      ]}
      onChange={({ detail }) => onChange(detail.selectedId === 'bulk' ? 'bulk' : 'individual')}
    />
  );
}

function bulkErrorText(entries: readonly string[], errors: SetErrors): string | undefined {
  const { entryErrors } = errors;
  if (!entryErrors) return errors.entries;
  const wrong = entries.filter((_entry, index) => entryErrors[index]);
  const names = wrong.slice(0, WRONG_ENTRIES_SHOWN).join(', ');
  const rest = wrong.length - WRONG_ENTRIES_SHOWN;
  return `${entryErrors.find(Boolean)} Not valid: ${names}${rest > 0 ? ` and ${rest} more` : ''}`;
}

interface EntryFieldsProps {
  kind: SetKind;
  mode: EntryMode;
  entries: string[];
  errors: SetErrors;
  onChange: (entries: string[]) => void;
}

/** The IP addresses or regular expressions of a set. */
export function EntryFields({ kind, mode, entries, errors, onChange }: EntryFieldsProps) {
  const { texts } = kind;
  const left = Math.max(0, kind.maxEntries - toEntries(kind, entries).length);
  if (mode === 'bulk') {
    return (
      <FormField
        label={texts.entries}
        description="Enter one on each line."
        constraintText={texts.moreEntries(left)}
        errorText={bulkErrorText(entries, errors)}
      >
        <Textarea
          value={entries.join('\n')}
          rows={BULK_ROWS}
          placeholder={texts.entryPlaceholder}
          spellcheck={false}
          onChange={({ detail }) => onChange(detail.value === '' ? [] : detail.value.split('\n'))}
        />
      </FormField>
    );
  }
  return (
    <SpaceBetween size="xxs">
      {entries.length > 0 && <Box variant="awsui-key-label">{texts.entriesLabel}</Box>}
      <TextListEditor
        values={entries}
        itemLabel={texts.entryHeader}
        emptyText={texts.noEntries}
        addLabel={texts.addEntry}
        placeholder={texts.entryPlaceholder}
        errors={errors.entryErrors}
        onChange={onChange}
      />
      <Box color="text-body-secondary" fontSize="body-s">
        {texts.moreEntries(left)}
      </Box>
      {errors.entries !== undefined && (
        <Box color="text-status-error" fontSize="body-s">
          <span role="alert">{errors.entries}</span>
        </Box>
      )}
    </SpaceBetween>
  );
}
