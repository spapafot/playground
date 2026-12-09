export type CodeEditorLanguage = 'json' | 'yaml' | 'text';

/** The props of the lazily loaded CodeMirror editor and of its test stub. */
export interface CodeMirrorEditorProps {
  value: string;
  onChange?: (value: string) => void;
  language: CodeEditorLanguage;
  readOnly: boolean;
  /** CSS length, for example "200px". Without one the editor is as tall as its content. */
  minHeight?: string;
  ariaLabel: string;
}
