import Box from '@cloudscape-design/components/box';

import type { ReplacedValue } from '../utils/edited-form';
import { ChangedElsewhereAlert } from './ChangedElsewhereAlert';

const MAX_TEXT_LENGTH = 200;
const NO_VALUE = 'none';

interface ChangedFieldsAlertProps {
  /** Starts the title, for example "The alarm". */
  setting: string;
  /** The stored values that the next save replaces. */
  replaced: readonly ReplacedValue[];
  /** More sentences about what changed elsewhere, for example a target that was removed. */
  notes?: readonly string[];
}

function shorten(text: string): string {
  const line = text.trim().replace(/\s+/g, ' ');
  return line.length > MAX_TEXT_LENGTH ? `${line.slice(0, MAX_TEXT_LENGTH)}...` : line;
}

/** The ChangedElsewhereAlert of a form that uses useEditForm, which saves single fields. */
export function ChangedFieldsAlert({ setting, replaced, notes = [] }: ChangedFieldsAlertProps) {
  return (
    <ChangedElsewhereAlert setting={setting}>
      The fields that you left alone now show the new values. The fields that you changed, and those
      that only make sense together with them, stay as you see them.{' '}
      {replaced.length === 0
        ? 'Saving again stores the form as you see it.'
        : 'Saving again replaces these stored values:'}
      {replaced.length > 0 && (
        <Box variant="div">
          <ul>
            {replaced.map(({ label, text }) => (
              <li key={label}>
                {label}: {shorten(text) || NO_VALUE}
              </li>
            ))}
          </ul>
        </Box>
      )}
      {notes.map((note) => (
        <Box key={note} variant="p">
          {note}
        </Box>
      ))}
    </ChangedElsewhereAlert>
  );
}
