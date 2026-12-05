import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonEditor } from '../../../components/JsonEditor';
import { getJsonErrorText } from '../../../utils/json';
import { countPolicyCharacters, MAX_POLICY_CHARACTERS } from '../iam-format';

const EDITOR_HEIGHT_PX = 360;

interface PolicyEditorProps {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  /** A message from the form or the API; replaces the JSON syntax message. */
  errorText?: string;
  /** Managed policies show "6042 of 6144 characters remaining" under the editor. */
  showCharacterCount?: boolean;
}

/**
 * The console's JSON policy editor without its visual side panel: the code editor, its status
 * bar, the remaining characters and the JSON syntax error under the editor.
 */
export function PolicyEditor({
  value,
  onChange,
  ariaLabel,
  errorText,
  showCharacterCount = false,
}: PolicyEditorProps) {
  const syntaxError = getJsonErrorText(value);
  const shownError = errorText ?? syntaxError;
  const remainingCharacters = MAX_POLICY_CHARACTERS - countPolicyCharacters(value);

  return (
    <SpaceBetween size="xs">
      <JsonEditor
        value={value}
        onChange={onChange}
        ariaLabel={ariaLabel}
        height={EDITOR_HEIGHT_PX}
        errorText={shownError}
      />
      {showCharacterCount && (
        <Box
          variant="small"
          textAlign="right"
          color={remainingCharacters < 0 ? 'text-status-error' : 'text-body-secondary'}
        >
          {remainingCharacters} of {MAX_POLICY_CHARACTERS} characters remaining
        </Box>
      )}
    </SpaceBetween>
  );
}
