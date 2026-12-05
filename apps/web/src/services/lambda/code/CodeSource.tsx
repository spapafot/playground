import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState, type KeyboardEvent } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { JsonEditor } from '../../../components/JsonEditor';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { DEFAULT_TEST_EVENT, editorLanguageFor } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { useDeployCode, useFunctionCode, useInvokeFunction } from '../lambda-queries';
import type { FileChange, FunctionCode, FunctionDetail } from '../lambda-types';
import { useTestEvents } from '../test-events';
import { findHandlerFile, formatExecutionOutput } from './execution-output';
import './code.css';

const EDITOR_HEIGHT_PX = 420;
const DEPLOY_SHORTCUT_KEY = 'u';
const TEST_SHORTCUT_KEY = 'i';
const UNSAVED_EVENT_NAME = '(unsaved) test event';

interface CodeSourceProps {
  functionDetail: FunctionDetail;
  /** A published version: its code is shown read-only. */
  qualifier?: string;
}

interface CodeActions {
  deploy: (changes: FileChange[]) => void;
  isDeploying: boolean;
  test: () => void;
  isTesting: boolean;
  /** The "Execution results" text of the last test, or null before the first one. */
  output: string | null;
}

interface CodeWorkspaceProps extends CodeSourceProps {
  code: FunctionCode;
  actions: CodeActions;
}

/** The file list and editor; remounted with fresh files after each deploy. */
function CodeWorkspace({ functionDetail, qualifier, code, actions }: CodeWorkspaceProps) {
  const { functionName } = functionDetail;
  const isReadOnly = qualifier !== undefined;
  const testEvents = useTestEvents(functionName);
  const originals = Object.fromEntries(code.files.map((file) => [file.path, file.content]));
  const [drafts, setDrafts] = useState<Record<string, string>>(originals);
  const [openPath, setOpenPath] = useState(
    findHandlerFile(
      functionDetail.handler,
      code.files.map((file) => file.path),
    ),
  );
  const { output } = actions;
  const changedPaths = code.files
    .map((file) => file.path)
    .filter((path) => drafts[path] !== originals[path]);
  const hasChanges = changedPaths.length > 0;
  const selectedEvent = testEvents.events.find((item) => item.name === testEvents.selectedName);

  function deploy(): void {
    if (isReadOnly || !hasChanges || actions.isDeploying) return;
    actions.deploy(changedPaths.map((path) => ({ path, content: drafts[path] ?? '' })));
  }

  function test(): void {
    if (!actions.isTesting) actions.test();
  }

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
          <nav aria-label="Explorer">
            <div className="lambda-code-section-title">Explorer</div>
            <div className="lambda-code-folder">{functionName.toUpperCase()}</div>
            <ul className="lambda-code-files">
              {code.files.map((file) => (
                <li key={file.path}>
                  <button
                    type="button"
                    className={
                      file.path === openPath
                        ? 'lambda-code-file lambda-code-file-open'
                        : 'lambda-code-file'
                    }
                    aria-current={file.path === openPath ? 'true' : undefined}
                    onClick={() => setOpenPath(file.path)}
                  >
                    {file.path}
                    {drafts[file.path] !== originals[file.path] ? ' •' : ''}
                  </button>
                </li>
              ))}
              {code.omittedFiles.map((file) => (
                <li key={file.path} className="lambda-code-file lambda-code-file-omitted">
                  {file.path} ({file.reason === 'binary' ? 'binary' : 'too large to open'})
                </li>
              ))}
            </ul>
          </nav>
          {!isReadOnly && (
            <section aria-label="Deploy">
              <div className="lambda-code-section-title">Deploy</div>
              <SpaceBetween size="xs">
                {hasChanges ? (
                  <StatusIndicator type="warning">Changes not deployed</StatusIndicator>
                ) : (
                  <StatusIndicator type="success">Current</StatusIndicator>
                )}
                <Button
                  variant="primary"
                  fullWidth
                  disabled={!hasChanges}
                  loading={actions.isDeploying}
                  onClick={deploy}
                >
                  Deploy (Ctrl+Shift+U)
                </Button>
                <Button variant="primary" fullWidth loading={actions.isTesting} onClick={test}>
                  Test (Ctrl+Shift+I)
                </Button>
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
                <li key={item.name}>
                  <button
                    type="button"
                    className={
                      item.name === testEvents.selectedName
                        ? 'lambda-code-file lambda-code-file-open'
                        : 'lambda-code-file'
                    }
                    aria-pressed={item.name === testEvents.selectedName}
                    onClick={() => testEvents.selectEvent(item.name)}
                  >
                    {item.name}
                  </button>
                </li>
              ))}
            </ul>
          </section>
          {isReadOnly && (
            <Button variant="primary" fullWidth loading={actions.isTesting} onClick={test}>
              Test (Ctrl+Shift+I)
            </Button>
          )}
        </SpaceBetween>
      </div>
      <div className="lambda-code-main">
        <SpaceBetween size="s">
          {openPath === undefined ? (
            <Box color="text-body-secondary" padding="l" textAlign="center">
              The deployment package has no text files to show.
            </Box>
          ) : (
            <>
              <div className="lambda-code-editor-tab">{openPath}</div>
              <JsonEditor
                key={openPath}
                value={drafts[openPath] ?? ''}
                ariaLabel={`Code editor for ${openPath}`}
                language={editorLanguageFor(openPath)}
                validate={false}
                readOnly={isReadOnly}
                height={EDITOR_HEIGHT_PX}
                onChange={(value) => setDrafts((current) => ({ ...current, [openPath]: value }))}
              />
            </>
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

export function CodeSource({ functionDetail, qualifier }: CodeSourceProps) {
  const { functionName } = functionDetail;
  const { notify } = useNotifications();
  const reportError = useReportError();
  const {
    data: code,
    error,
    isPending,
    refetch,
    dataUpdatedAt,
  } = useFunctionCode(functionName, qualifier);
  // The mutations live here, not in the workspace: a deploy remounts the workspace before the
  // mutation's own callbacks would run
  const deployCode = useDeployCode(functionName);
  const invokeFunction = useInvokeFunction(functionName);
  const testEvents = useTestEvents(functionName);
  const [output, setOutput] = useState<string | null>(null);

  const actions: CodeActions = {
    deploy: (changes) =>
      deployCode.mutate(changes, {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Successfully updated the function ${functionName}.`,
          }),
        onError: (deployError) =>
          reportError(deployError, `Failed to deploy the function ${functionName}`),
      }),
    isDeploying: deployCode.isPending,
    test: () => {
      const selectedEvent = testEvents.events.find((item) => item.name === testEvents.selectedName);
      const eventName = selectedEvent?.name ?? UNSAVED_EVENT_NAME;
      invokeFunction.mutate(
        {
          payload: selectedEvent?.event ?? DEFAULT_TEST_EVENT,
          invocationType: 'RequestResponse',
          qualifier,
        },
        {
          onSuccess: (result) => setOutput(formatExecutionOutput(result, eventName)),
          onError: (invokeError) =>
            reportError(invokeError, `Failed to invoke the function ${functionName}`),
        },
      );
    },
    isTesting: invokeFunction.isPending,
    output,
  };

  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Code source" />}>
          Code source
        </Header>
      }
    >
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="code" onRetry={() => void refetch()} />
      )}
      {isPending && <LoadingState text="Loading code" />}
      {code && !code.editable && (
        <Alert type="info" header="The code cannot be shown">
          {code.unavailableReason ?? 'The deployment package cannot be opened in the editor.'}
        </Alert>
      )}
      {code?.editable && (
        // Starts over with the deployed files each time they are loaded again
        <CodeWorkspace
          key={dataUpdatedAt}
          functionDetail={functionDetail}
          qualifier={qualifier}
          code={code}
          actions={actions}
        />
      )}
    </Container>
  );
}
