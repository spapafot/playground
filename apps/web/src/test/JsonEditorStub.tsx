import type { JsonEditorProps } from '../components/JsonEditor';
import { getJsonErrorText } from '../utils/json';

/**
 * Stands in for JsonEditor in every test (see setup.ts): ace does not run in jsdom. Find it with
 * getByLabelText(ariaLabel) and type into it as into a textarea.
 */
export function JsonEditor({
  value,
  onChange,
  ariaLabel,
  readOnly = false,
  errorText,
  validate = true,
  language = 'json',
}: JsonEditorProps) {
  const validatesJson = validate && language === 'json';
  const shownErrorText = errorText ?? (validatesJson ? getJsonErrorText(value) : undefined);

  return (
    <div>
      <textarea
        aria-label={ariaLabel}
        value={value}
        readOnly={readOnly}
        onChange={(event) => onChange(event.target.value)}
      />
      {shownErrorText && <div>{shownErrorText}</div>}
    </div>
  );
}
