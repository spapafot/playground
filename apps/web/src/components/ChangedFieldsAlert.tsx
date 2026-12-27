import Box from '@cloudscape-design/components/box';
import ExpandableSection from '@cloudscape-design/components/expandable-section';

import type { ReplacedValue } from '../utils/edited-form';
import { ChangedElsewhereAlert } from './ChangedElsewhereAlert';
import { JsonBlock } from './JsonBlock';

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

/** One stored value. A long one opens in full, as the change can be behind the shortened text. */
function StoredValue({ label, text }: ReplacedValue) {
  const line = text.trim().replace(/\s+/g, ' ');
  if (line.length <= MAX_TEXT_LENGTH) return `${label}: ${line || NO_VALUE}`;
  return (
    <>
      {label}: {line.slice(0, MAX_TEXT_LENGTH)}...
      <ExpandableSection variant="inline" headerText="Show the whole value">
        <JsonBlock text={text.trim()} label={label} />
      </ExpandableSection>
    </>
  );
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
            {replaced.map((value) => (
              <li key={value.label}>
                <StoredValue {...value} />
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
