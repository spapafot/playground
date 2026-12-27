import Box from '@cloudscape-design/components/box';

import type { LimitedCheck } from '../safeguards-types';
import { limitText } from './limited-checks';

interface LimitNoteProps {
  limitedChecks: readonly LimitedCheck[];
  list: LimitedCheck['list'];
  entry: string;
}

/** Says that a filter is off or only detects, which its entry does not show otherwise. */
export function LimitNote({ limitedChecks, list, entry }: LimitNoteProps) {
  const text = limitText(limitedChecks, list, entry);
  if (!text) return null;
  return (
    <>
      {/* Keeps the note apart from the entry's name for a screen reader */}{' '}
      <Box variant="small" color="text-status-warning" display="block">
        {text}
      </Box>
    </>
  );
}
