import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState, type KeyboardEvent } from 'react';

import { JsonEditor } from '../../../components/JsonEditor';
import { RouterLink } from '../../../components/RouterLink';
import { editorLanguageFor } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import type { CodeChanges, FunctionCode, FunctionDetail } from '../lambda-types';
import { useTestEventList } from '../test-event-list';
import {
  addFile,
  deleteFile,
  hasChanges,
  renameFile,
  setFileContent,
  toCodeChanges,
  toCodeDraft,
} from './code-draft';
import { CodeExplorer } from './CodeExplorer';
import { findHandlerFile } from './execution-output';
import './code.css';

const EDITOR_HEIGHT_PX = 420;
const DEPLOY_SHORTCUT_KEY = 'u';
const TEST_SHORTCUT_KEY = 'i';

export interface CodeActions {
  deploy: (changes: CodeChanges) => void;
  isDeploying: boolean;
  test: () => void;
  isTesting: boolean;
  /** Set when the function cannot be tested from the editor. */
  testBlockedReason?: string;
  /** The "Execution results" text of the last test, or null before the first one. */
  output: string | null;
}

interface CodeWorkspaceProps {
  functionDetail: FunctionDetail;
  /** A published version: its code is shown read-only. */
  qualifier?: string;
  code: FunctionCode;
  actions: CodeActions;
}

/** The file list and editor; remounted with fresh files after each deploy. */
export function CodeWorkspace({ functionDetail, qualifier, code, actions }: CodeWorkspaceProps) {
  const { functionName } = functionDetail;
  const isReadOnly = qualifier !== undefined;
  const testEvents = useTestEventList(functionName);
  const [draft, setDraft] = useState(() => toCodeDraft(code));
  const [openPath, setOpenPath] = useState<string | undefined>(
    findHandlerFile(
      functionDetail.handler,
      code.files.map((file) => file.path),
    ),
  );
  const { output } = actions;
  const openFile = draft.files.find((file) => file.path === openPath);
  const isChanged = hasChanges(draft);
  const selectedEvent = testEvents.selected;

  function deploy(): void {
    if (isReadOnly || !isChanged || actions.isDeploying) return;
    actions.deploy(toCodeChanges(draft));
  }

  function test(): void {
    if (!actions.isTesting && !actions.testBlockedReason) actions.test();
  }

  const testButton = (
    <Button
      variant="primary"
      fullWidth
      loading={actions.isTesting}
      disabled={actions.testBlockedReason !== undefined}
      disabledReason={actions.testBlockedReason}
      onClick={test}
    >
      Test (Ctrl+Shift+I)
    </Button>
  );

  // The console's shortcuts: Ctrl+Shift+U deploys, Ctrl+Shift+I tests
  function handleShortcut(event: KeyboardEvent<HTMLDivElement>): void {
    if (!event.ctrlKey || !event.shiftKey) return;
    const key = event.key.toLowerCase();
    if (key === DEPLOY_SHORTCUT_KEY) {
      event.preventDefault();
      deploy();
    }
    if (key === TEST_SHORTCUT_KEY) {
      event.preventDefault();
      test();
    }
  }

  return (
    <div className="lambda-code-workspace" onKeyDown={handleShortcut}>
      <div className="lambda-code-sidebar">
        <SpaceBetween size="l">
          <CodeExplorer
            folderName={functionName.toUpperCase()}
            draft={draft}
            openPath={openPath}
            isReadOnly={isReadOnly}
            onOpen={setOpenPath}
            onAdd={(path) => {
              setDraft((current) => addFile(current, path));
              setOpenPath(path);
            }}
            onRename={(path, newPath) => {
              setDraft((current) => renameFile(current, path, newPath));
              setOpenPath(newPath);
            }}
            onDelete={(path) => {
              setDraft((current) => deleteFile(current, path));
              setOpenPath(draft.files.find((file) => file.path !== path)?.path);
            }}
          />
          {!isReadOnly && (
            <section aria-label="Deploy">
              <div className="lambda-code-section-title">Deploy</div>
              <SpaceBetween size="xs">
                {isChanged ? (
                  <StatusIndicator type="warning">Changes not deployed</StatusIndicator>
                ) : (
                  <StatusIndicator type="success">Current</StatusIndicator>
                )}
                <Button
                  variant="primary"
                  fullWidth
                  disabled={!isChanged}
                  loading={actions.isDeploying}
                  onClick={deploy}
                >
                  Deploy (Ctrl+Shift+U)
                </Button>
                {testButton}
              </SpaceBetween>
            </section>
          )}
          <section aria-label="Test events">
            <div className="lambda-code-section-title">
              Test events [{selectedEvent ? `Selected: ${selectedEvent.name}` : 'None selected'}]
            </div>
            <ul className="lambda-code-files">
              <li>
                <RouterLink
                  href={
                    isReadOnly
                      ? lambdaPaths.version(functionName, qualifier ?? '', 'testing')
                      : lambdaPaths.function(functionName, 'testing')
                  }
                >
                  + Create new test event
                </RouterLink>
              </li>
              {testEvents.events.map((item) => (
                <li key={item.key}>
                  <button
                    type="button"
                    className={
                      item.key === selectedEvent?.key
                        ? 'lambda-code-file lambda-code-file-open'
                        : 'lambda-code-file'
                    }
                    aria-pressed={item.key === selectedEvent?.key}
                    onClick={() => testEvents.selectEvent(item.key)}
                  >
                    {item.sharing === 'shareable' ? `${item.name} (shareable)` : item.name}
                  </button>
                </li>
              ))}
            </ul>
          </section>
          {isReadOnly && testButton}
        </SpaceBetween>
      </div>
      <div className="lambda-code-main">
        <SpaceBetween size="s">
          {openFile?.content == null ? (
            <Box color="text-body-secondary" padding="l" textAlign="center">
              {openFile
                ? `The editor can't open ${openFile.path}: the file is ${openFile.note ?? 'binary'}.`
                : 'Choose a file to open it in the editor.'}
            </Box>
          ) : (
            <SpaceBetween size="s">
              <div className="lambda-code-editor-tab">{openFile.path}</div>
              <JsonEditor
                key={openFile.path}
                value={openFile.content}
                ariaLabel={`Code editor for ${openFile.path}`}
                language={editorLanguageFor(openFile.path)}
                validate={false}
                readOnly={isReadOnly}
                height={EDITOR_HEIGHT_PX}
                onChange={(value) =>
                  setDraft((current) => setFileContent(current, openFile.path, value))
                }
              />
            </SpaceBetween>
          )}
          {output !== null && (
            <section aria-label="Execution results">
              <div className="lambda-code-section-title">Output - Execution results</div>
              <pre className="lambda-output">{output}</pre>
            </section>
          )}
        </SpaceBetween>
      </div>
    </div>
  );
}
