import { json, jsonParseLinter } from '@codemirror/lang-json';
import { yaml } from '@codemirror/lang-yaml';
import { linter, lintGutter } from '@codemirror/lint';
import { vscodeLight } from '@uiw/codemirror-theme-vscode';
import CodeMirror, { EditorView, type Extension } from '@uiw/react-codemirror';
import { useMemo } from 'react';

import type { CodeEditorLanguage, CodeMirrorEditorProps } from './code-editor-types';

function languageExtensions(language: CodeEditorLanguage): Extension[] {
  switch (language) {
    case 'json':
      return [json(), linter(jsonParseLinter()), lintGutter()];
    case 'yaml':
      return [yaml()];
    case 'text':
      return [];
  }
}

/**
 * CodeMirror 6 with the VS Code light theme, as the console's build spec and redirect editors.
 * CodeEditorCard loads this module lazily, so CodeMirror is its own chunk. Tests replace it with
 * CodeMirrorEditorStub (src/test/setup.ts): CodeMirror measures layout that jsdom lacks.
 */
export default function CodeMirrorEditor({
  value,
  onChange,
  language,
  readOnly,
  minHeight,
  ariaLabel,
}: CodeMirrorEditorProps) {
  const extensions = useMemo(
    () => [
      ...languageExtensions(language),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ 'aria-label': ariaLabel }),
    ],
    [language, ariaLabel],
  );
  return (
    <CodeMirror
      value={value}
      onChange={onChange}
      extensions={extensions}
      theme={vscodeLight}
      editable={!readOnly}
      readOnly={readOnly}
      minHeight={minHeight}
      basicSetup={{ lineNumbers: true, foldGutter: true, highlightActiveLine: !readOnly }}
    />
  );
}
