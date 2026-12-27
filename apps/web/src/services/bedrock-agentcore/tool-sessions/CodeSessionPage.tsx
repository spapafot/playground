import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { type EditorLanguage, JsonEditor } from '../../../components/JsonEditor';
import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { describeFailure, useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { StatusCell } from '../tools/components/StatusCell';
import { toolsPaths } from '../tools/tools-paths';
import { isRunning } from './session-status';
import { useCodeSession, useRunCode, useStopSession } from './tool-sessions-queries';
import type { CodeResult, CodeSession, RunLanguage } from './tool-sessions-types';

interface LanguageOption {
  value: RunLanguage;
  label: string;
  editorLanguage: EditorLanguage;
}

const PYTHON_OPTION: LanguageOption = {
  value: 'PYTHON',
  label: 'Python',
  editorLanguage: 'python',
};
const LANGUAGE_OPTIONS: LanguageOption[] = [
  PYTHON_OPTION,
  { value: 'JAVASCRIPT', label: 'JavaScript', editorLanguage: 'javascript' },
  { value: 'SHELL', label: 'Shell command', editorLanguage: 'text' },
];

function SessionDetails({ session }: { session: CodeSession }) {
  const { timeoutSeconds } = session;
  return (
    <Container header={<Header variant="h2">Session details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Session ID', value: session.id },
          { label: 'Name', value: session.name ?? EMPTY_VALUE },
          { label: 'Status', value: <StatusCell status={session.status} /> },
          {
            label: 'Session timeout',
            value: timeoutSeconds === null ? EMPTY_VALUE : `${timeoutSeconds} seconds`,
          },
          { label: 'Created', value: formatDateTime(session.createdAt) },
        ]}
      />
    </Container>
  );
}

function PrintedText({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <JsonBlock label={label} text={text} showCopyButton />
    </div>
  );
}

function Result({ result }: { result: CodeResult }) {
  return (
    <SpaceBetween size="m">
      <KeyValuePairs
        columns={2}
        items={[
          { label: 'Exit code', value: result.exitCode ?? EMPTY_VALUE },
          {
            label: 'Duration',
            value: result.durationMs === null ? EMPTY_VALUE : `${Math.round(result.durationMs)} ms`,
          },
        ]}
      />
      {result.output !== '' && <PrintedText label="Output" text={result.output} />}
      {result.errorOutput !== '' && <PrintedText label="Error output" text={result.errorOutput} />}
      {!result.output && !result.errorOutput && (
        <Box color="text-body-secondary">The code printed nothing.</Box>
      )}
    </SpaceBetween>
  );
}

interface CodeRunnerProps {
  toolId: string;
  session: CodeSession;
}

/** Stays after the session has ended, so that the code and the last result are not lost. */
function CodeRunner({ toolId, session }: CodeRunnerProps) {
  const [language, setLanguage] = useState(PYTHON_OPTION);
  const [code, setCode] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const run = useRunCode(toolId, session.id);
  const failure = run.error && describeFailure(run.error, 'The code was not run');
  const codeError = code.trim() ? undefined : 'Enter the code to run.';

  function submit(): void {
    setHasSubmitted(true);
    if (codeError) return;
    run.mutate({ language: language.value, code });
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="Variables and files stay from one run to the next, until the session ends. It stays open until you stop it or it times out, also when you leave this page."
          >
            Run code
          </Header>
        }
        footer={
          <DoubleClickGuard>
            <Button
              variant="primary"
              disabled={!isRunning(session)}
              loading={run.isPending}
              onClick={submit}
            >
              Run
            </Button>
          </DoubleClickGuard>
        }
      >
        <SpaceBetween size="l">
          <FormField label="Language">
            <Select
              selectedOption={language}
              options={LANGUAGE_OPTIONS}
              onChange={({ detail }) =>
                setLanguage(
                  LANGUAGE_OPTIONS.find(({ value }) => value === detail.selectedOption.value) ??
                    PYTHON_OPTION,
                )
              }
            />
          </FormField>
          <FormField label="Code" stretch>
            {/* The editor loads the colors of a language only when it opens */}
            <JsonEditor
              key={language.value}
              ariaLabel="Code"
              language={language.editorLanguage}
              value={code}
              onChange={setCode}
              errorText={hasSubmitted ? codeError : undefined}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Result</Header>}>
        {failure ? (
          <Alert type={failure.type} header={failure.header}>
            {failure.content}
          </Alert>
        ) : run.data ? (
          <Result result={run.data} />
        ) : (
          <Box color="text-body-secondary">
            {run.isPending ? 'The code is running.' : 'Run code to see what it prints.'}
          </Box>
        )}
      </Container>
    </SpaceBetween>
  );
}

/** Built without a capture. Runs code in a session, as an agent does. */
export function CodeSessionPage() {
  const { codeInterpreterId = '', sessionId = '' } = useParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: session, error, refetch } = useCodeSession(codeInterpreterId, sessionId);
  const stopSession = useStopSession('code-interpreter', codeInterpreterId);
  const backHref = toolsPaths.codeInterpreterDetails(codeInterpreterId);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Session not found"
        message={`Session ${sessionId} does not exist in the emulator.`}
        backHref={backHref}
        backText="Go to the code interpreter"
      />
    );
  }

  function stop(): void {
    stopSession.mutate(sessionId, {
      onSuccess: () => notify({ type: 'success', content: `Session ${sessionId} was stopped.` }),
      onError: (stopError) => reportError(stopError, `Failed to stop session ${sessionId}`),
    });
  }

  function renderContent() {
    if (!session) {
      return error ? (
        <ResourceErrorAlert error={error} resourceLabel="session" onRetry={() => void refetch()} />
      ) : (
        <LoadingState text="Loading session" />
      );
    }
    return (
      <SpaceBetween size="l">
        <Alert type="info">
          The code runs inside the emulator. It has no network and no extra Python packages, and a
          program that runs too long is stopped.
        </Alert>
        <SessionDetails session={session} />
        {!isRunning(session) && (
          <Alert type="info" header="This session has ended">
            Its variables and files are gone. Start another session to run code.
          </Alert>
        )}
        <CodeRunner toolId={codeInterpreterId} session={session} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            session && (
              <Button
                disabled={!isRunning(session)}
                disabledReason="The session has ended."
                loading={stopSession.isPending}
                onClick={stop}
              >
                Stop session
              </Button>
            )
          }
        >
          {session?.name ?? sessionId}
        </Header>
      }
    >
      {renderContent()}
    </ContentLayout>
  );
}
