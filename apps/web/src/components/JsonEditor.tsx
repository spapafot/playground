import CodeEditor, { type CodeEditorProps } from '@cloudscape-design/components/code-editor';
import FormField from '@cloudscape-design/components/form-field';
import type { Ace } from 'ace-builds';
import { useEffect, useRef, useState } from 'react';

import { getJsonErrorText } from '../utils/json';

type AceModule = typeof import('ace-builds');
export type EditorLanguage = 'json' | 'text' | 'javascript' | 'python' | 'sql';
type AceEditorElement = HTMLElement & { env?: { editor?: Ace.Editor } };

export interface JsonEditorProps {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  readOnly?: boolean;
  /** Initial height of the editing area in pixels; the user can resize it. */
  height?: number;
  /** Shown under the editor instead of the built-in JSON syntax message. */
  errorText?: string;
  /** Shows the JSON syntax error under the editor while the value does not parse. */
  validate?: boolean;
  /**
   * "text" for free-form bodies such as message payloads. "javascript" and "python" are for
   * function code, "sql" for the RDS query editor. Only "json" is validated.
   */
  language?: EditorLanguage;
}

const DEFAULT_HEIGHT_PX = 240;
/**
 * Only themes bundled by loadAce: picking any other in the preferences would make ace fetch a
 * script the app does not serve. Cloudscape needs at least one light and one dark theme.
 */
const AVAILABLE_THEMES: CodeEditorProps.AvailableThemes = {
  light: ['dawn'],
  dark: ['tomorrow_night_bright'],
};

const I18N_STRINGS: CodeEditorProps.I18nStrings = {
  loadingState: 'Loading code editor',
  errorState: 'There was an error loading the code editor.',
  errorStateRecovery: 'Retry',
  editorGroupAriaLabel: 'Code editor',
  statusBarGroupAriaLabel: 'Status bar',
  cursorPosition: (row, column) => `Ln ${row}, Col ${column}`,
  errorsTab: 'Errors',
  warningsTab: 'Warnings',
  preferencesButtonAriaLabel: 'Preferences',
  paneCloseButtonAriaLabel: 'Close',
  preferencesModalHeader: 'Preferences',
  preferencesModalCancel: 'Cancel',
  preferencesModalConfirm: 'Confirm',
  preferencesModalCloseAriaLabel: 'Close modal',
  preferencesModalWrapLines: 'Wrap lines',
  preferencesModalTheme: 'Theme',
  preferencesModalLightThemes: 'Light themes',
  preferencesModalDarkThemes: 'Dark themes',
  preferencesModalThemeFilteringPlaceholder: 'Find theme',
  preferencesModalThemeFilteringAriaLabel: 'Find theme',
  preferencesModalThemeFilteringClearAriaLabel: 'Clear',
  resizeHandleAriaLabel: 'Resize editor',
  resizeHandleTooltipText: 'Drag or select to resize',
};

/** Ace syntax modes other than JSON, loaded only by the editors that need them. */
const EXTRA_MODES: Partial<Record<EditorLanguage, () => Promise<unknown>>> = {
  // language_tools would fetch each mode's snippets by URL, which the app does not serve
  javascript: () =>
    Promise.all([
      import('ace-builds/src-noconflict/mode-javascript'),
      import('ace-builds/src-noconflict/snippets/javascript'),
    ]),
  python: () =>
    Promise.all([
      import('ace-builds/src-noconflict/mode-python'),
      import('ace-builds/src-noconflict/snippets/python'),
    ]),
  sql: () =>
    Promise.all([
      import('ace-builds/src-noconflict/mode-sql'),
      import('ace-builds/src-noconflict/snippets/sql'),
    ]),
};

/** Loaded on first use, so ace stays out of the main bundle. */
async function loadAce(language: EditorLanguage): Promise<AceModule> {
  const aceModule: AceModule & { default?: AceModule } = await import('ace-builds');
  // The CommonJS build can arrive as the namespace itself or as its default export.
  const ace = aceModule.default ?? aceModule;
  // These files register themselves on the global ace object, so they load after it.
  await Promise.all([
    import('ace-builds/src-noconflict/mode-json'),
    import('ace-builds/src-noconflict/theme-dawn'),
    import('ace-builds/src-noconflict/theme-tomorrow_night_bright'),
    // Cloudscape turns on autocompletion, which ace would otherwise fetch by URL.
    import('ace-builds/src-noconflict/ext-language_tools'),
    EXTRA_MODES[language]?.(),
  ]);
  // The syntax worker is fetched by URL too; the message under the editor replaces it.
  ace.config.setDefaultValue('session', 'useWorker', false);
  return ace;
}

/**
 * Cloudscape code editor for JSON (and, through language, function code). Wrap it in a FormField for the label; pass validation from
 * the form through errorText so the editor shows a single message.
 */
export function JsonEditor({
  value,
  onChange,
  ariaLabel,
  readOnly = false,
  height = DEFAULT_HEIGHT_PX,
  errorText,
  validate = true,
  language = 'json',
}: JsonEditorProps) {
  const [ace, setAce] = useState<AceModule>();
  const [isLoading, setIsLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [preferences, setPreferences] = useState<CodeEditorProps.Preferences>();
  const [contentHeight, setContentHeight] = useState(height);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isCancelled = false;
    async function load(): Promise<void> {
      let loadedAce: AceModule | undefined;
      try {
        loadedAce = await loadAce(language);
      } catch {
        // Without ace the code editor shows its error state with a Retry button.
        loadedAce = undefined;
      }
      if (!isCancelled) {
        setAce(loadedAce);
        setIsLoading(false);
      }
    }
    void load();
    return () => {
      isCancelled = true;
    };
  }, [loadAttempt, language]);

  // Cloudscape has no read-only prop; its ace instance hangs off the editor element.
  useEffect(() => {
    const element = containerRef.current?.querySelector<AceEditorElement>('.ace_editor');
    element?.env?.editor?.setReadOnly(readOnly);
  }, [ace, isLoading, readOnly]);

  const validatesJson = validate && language === 'json';
  const shownErrorText = errorText ?? (validatesJson ? getJsonErrorText(value) : undefined);

  return (
    <div ref={containerRef}>
      <FormField stretch errorText={shownErrorText}>
        <CodeEditor
          ace={ace}
          language={language}
          value={value}
          ariaLabel={ariaLabel}
          loading={isLoading}
          i18nStrings={I18N_STRINGS}
          themes={AVAILABLE_THEMES}
          preferences={preferences}
          editorContentHeight={contentHeight}
          onEditorContentResize={({ detail }) => setContentHeight(detail.height)}
          onPreferencesChange={({ detail }) => setPreferences(detail)}
          onDelayedChange={({ detail }) => onChange(detail.value)}
          onRecoveryClick={() => {
            setIsLoading(true);
            setLoadAttempt((attempt) => attempt + 1);
          }}
        />
      </FormField>
    </div>
  );
}
