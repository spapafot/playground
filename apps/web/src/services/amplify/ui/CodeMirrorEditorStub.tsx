import type { CodeMirrorEditorProps } from './code-editor-types';

/** Stands in for CodeMirrorEditor in tests: a textarea with the same value and label. */
export default function CodeMirrorEditorStub({
  value,
  onChange,
  language,
  readOnly,
  ariaLabel,
}: CodeMirrorEditorProps) {
  return (
    <textarea
      aria-label={ariaLabel}
      data-language={language}
      value={value}
      readOnly={readOnly}
      onChange={(event) => onChange?.(event.target.value)}
    />
  );
}
