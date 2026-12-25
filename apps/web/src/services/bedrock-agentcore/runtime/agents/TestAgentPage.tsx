import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../../api/client';
import { JsonBlock } from '../../../../components/JsonBlock';
import { JsonEditor } from '../../../../components/JsonEditor';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { describeFailure, useNotifications, useReportError } from '../../../../shell/notifications';
import { getJsonErrorText } from '../../../../utils/json';
import { externalPaths } from '../../agentcore-paths';
import { formatJsonText } from '../../components/exact-json';
import { AgentNotFound } from '../components/AgentNotFound';
import { endAgentSession, invokeAgent } from '../runtime-api';
import { DEFAULT_ENDPOINT_NAME } from '../runtime-format';
import { useAgentRuntime, useAgentRuntimeEndpoints } from '../runtime-queries';
import type { AgentAnswer, AgentRuntime, InvokeAgentInput } from '../runtime-types';

const EXAMPLE_PAYLOAD = JSON.stringify({ prompt: 'Hello' }, null, 2);
const MIN_SESSION_ID_LENGTH = 33;
const MAX_SESSION_ID_LENGTH = 256;

function newSessionId(): string {
  return crypto.randomUUID();
}

function sessionIdError(sessionId: string): string | undefined {
  if (sessionId.length >= MIN_SESSION_ID_LENGTH && sessionId.length <= MAX_SESSION_ID_LENGTH) {
    return undefined;
  }
  return `Enter a session ID with ${MIN_SESSION_ID_LENGTH} to ${MAX_SESSION_ID_LENGTH} characters.`;
}

function payloadError(payload: string): string | undefined {
  return payload.trim() ? getJsonErrorText(payload) : 'Enter a payload.';
}

function logGroupName(agentRuntimeId: string, endpoint: string): string {
  return `/aws/bedrock-agentcore/runtimes/${agentRuntimeId}-${endpoint}`;
}

/** What to expect of a test here, which depends on how the agent was deployed. */
function EmulatorNote({ runtime }: { runtime: AgentRuntime }) {
  return (
    <Alert type={runtime.code?.runtime.startsWith('PYTHON') ? 'info' : 'warning'}>
      The emulator runs the code of agents that are deployed as Python code from Amazon S3. Agents
      from a container image or with Node.js code answer with an error.
      {runtime.jwt && ' It does not ask for the JSON Web Token that this agent expects.'}
    </Alert>
  );
}

function Answer({ answer }: { answer: AgentAnswer }) {
  return (
    <SpaceBetween size="m">
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Content type', value: answer.contentType ?? EMPTY_VALUE },
          { label: 'Size', value: `${answer.sizeInBytes} bytes` },
          { label: 'Session ID', value: answer.sessionId },
        ]}
      />
      {answer.text === null ? (
        <Box color="text-body-secondary">The answer is not text, so it is not shown.</Box>
      ) : (
        <JsonBlock label="Answer" text={formatJsonText(answer.text)} showCopyButton />
      )}
    </SpaceBetween>
  );
}

function AgentTester({ runtime }: { runtime: AgentRuntime }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const endpoints = useAgentRuntimeEndpoints(runtime.id);
  const [endpoint, setEndpoint] = useState<string>(DEFAULT_ENDPOINT_NAME);
  const [sessionId, setSessionId] = useState(newSessionId);
  const [payload, setPayload] = useState(EXAMPLE_PAYLOAD);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [isCanceled, setIsCanceled] = useState(false);
  // The last request that the agent answered, also with an error: its session can be ended
  const [answered, setAnswered] = useState<InvokeAgentInput | null>(null);
  const invocation = useMutation<AgentAnswer, ApiError, InvokeAgentInput>({
    mutationFn: async (input) => {
      const abortController = new AbortController();
      abortControllerRef.current = abortController;
      try {
        return await invokeAgent(runtime.id, input, abortController.signal);
      } finally {
        if (!abortController.signal.aborted) setAnswered(input);
      }
    },
  });
  const ending = useMutation<void, ApiError, InvokeAgentInput>({
    mutationFn: (sent) => endAgentSession(runtime.id, sent.sessionId, sent.endpoint),
  });
  const errors = { sessionId: sessionIdError(sessionId), payload: payloadError(payload) };
  const openSession = answered?.sessionId === sessionId ? answered : null;
  const failure = invocation.error && describeFailure(invocation.error, 'The agent did not answer');

  // Nobody waits for the answer once the page is closed
  useEffect(() => () => abortControllerRef.current?.abort(), []);

  function send(): void {
    setHasSubmitted(true);
    if (errors.sessionId || errors.payload) return;
    setIsCanceled(false);
    invocation.mutate({ endpoint, sessionId, payload });
  }

  function cancel(): void {
    abortControllerRef.current?.abort();
    setIsCanceled(true);
  }

  function endSession(session: InvokeAgentInput): void {
    ending.mutate(session, {
      onSuccess: () => {
        notify({ type: 'success', content: `Session ${session.sessionId} ended.` });
        setSessionId(newSessionId());
      },
      onError: (error) => reportError(error, 'Failed to end the session'),
    });
  }

  function renderAnswer() {
    if (isCanceled) {
      return (
        <Alert type="info" header="You canceled the request">
          Playground no longer waits for the answer. Code that the agent has already started runs to
          its end.
        </Alert>
      );
    }
    if (failure) {
      return (
        <Alert type={failure.type} header={failure.header}>
          {failure.content}
        </Alert>
      );
    }
    if (invocation.data) return <Answer answer={invocation.data} />;
    return (
      <Box color="text-body-secondary">
        {invocation.isPending ? 'Waiting for the answer.' : 'Send a request to see the answer.'}
      </Box>
    );
  }

  return (
    <SpaceBetween size="l">
      <EmulatorNote runtime={runtime} />
      <Container
        header={<Header variant="h2">Request</Header>}
        footer={
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="primary" loading={invocation.isPending} onClick={send}>
              Send
            </Button>
            <Button disabled={!invocation.isPending} onClick={cancel}>
              Cancel
            </Button>
            <Button
              disabled={!openSession || invocation.isPending}
              loading={ending.isPending}
              onClick={() => openSession && endSession(openSession)}
            >
              End session
            </Button>
          </SpaceBetween>
        }
      >
        <SpaceBetween size="l">
          <FormField label="Endpoint">
            <Select
              selectedOption={{ value: endpoint, label: endpoint }}
              options={(endpoints.data ?? []).map(({ name, liveVersion }) => ({
                value: name,
                label: name,
                description: liveVersion ? `Version ${liveVersion}` : undefined,
              }))}
              statusType={endpoints.isPending ? 'loading' : endpoints.error ? 'error' : 'finished'}
              loadingText="Loading endpoints"
              errorText="The endpoints could not be loaded."
              onChange={({ detail }) =>
                setEndpoint(detail.selectedOption.value ?? DEFAULT_ENDPOINT_NAME)
              }
            />
          </FormField>
          <FormField
            label="Session ID"
            description="Requests with the same session ID belong to one session."
            errorText={hasSubmitted && errors.sessionId}
            secondaryControl={
              <Button onClick={() => setSessionId(newSessionId())}>New session</Button>
            }
          >
            <Input value={sessionId} onChange={({ detail }) => setSessionId(detail.value)} />
          </FormField>
          <FormField
            label="Payload"
            description="The JSON that your agent's code receives."
            errorText={hasSubmitted && errors.payload}
            stretch
          >
            <JsonEditor ariaLabel="Payload" value={payload} onChange={setPayload} />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <RouterLink href={externalPaths.logGroup(logGroupName(runtime.id, endpoint))}>
                View logs in CloudWatch
              </RouterLink>
            }
          >
            Answer
          </Header>
        }
      >
        {renderAnswer()}
      </Container>
    </SpaceBetween>
  );
}

/** Built without a capture. Sends a request to an agent as its clients do. */
export function TestAgentPage() {
  const { agentRuntimeId = '' } = useParams();
  const { data: runtime, error, refetch } = useAgentRuntime(agentRuntimeId);

  if (isNotFound(error)) return <AgentNotFound id={agentRuntimeId} />;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Send a request to an endpoint of the agent and read what it answers."
        >
          Test agent
        </Header>
      }
    >
      {runtime ? (
        <AgentTester runtime={runtime} />
      ) : error ? (
        <ResourceErrorAlert error={error} resourceLabel="agent" onRetry={() => void refetch()} />
      ) : (
        <LoadingState text="Loading agent" />
      )}
    </ContentLayout>
  );
}
