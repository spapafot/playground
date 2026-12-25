import {
  type CodeInterpreterResult,
  type CodeInterpreterSessionSummary,
  type BrowserSessionSummary,
  GetCodeInterpreterSessionCommand,
  type GetCodeInterpreterSessionResponse,
  InvokeCodeInterpreterCommand,
  ListBrowserSessionsCommand,
  ListCodeInterpreterSessionsCommand,
  StartBrowserSessionCommand,
  StartCodeInterpreterSessionCommand,
  StopBrowserSessionCommand,
  StopCodeInterpreterSessionCommand,
} from '@aws-sdk/client-bedrock-agentcore';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, toIsoString } from '../identity-memory/identity-memory-format.js';

export const RUNNABLE_LANGUAGES = ['PYTHON', 'JAVASCRIPT', 'SHELL'] as const;

export interface ToolSessionDto {
  id: string;
  name: string | null;
  status: string | null;
  createdAt: string | null;
  lastUpdatedAt: string | null;
}

export interface CodeInterpreterSessionDto extends ToolSessionDto {
  timeoutSeconds: number | null;
}

export interface StartSessionInput {
  name?: string;
  timeoutSeconds: number;
}

export interface RunCodeInput {
  language: (typeof RUNNABLE_LANGUAGES)[number];
  code: string;
}

export interface CodeResultDto {
  output: string;
  errorOutput: string;
  /** Null when the code was not run. */
  exitCode: number | null;
  durationMs: number | null;
  isError: boolean;
}

function toSessionDto(
  session:
    BrowserSessionSummary | CodeInterpreterSessionSummary | GetCodeInterpreterSessionResponse,
): ToolSessionDto {
  return {
    id: session.sessionId ?? '',
    name: session.name ?? null,
    status: session.status ?? null,
    createdAt: toIsoString(session.createdAt),
    lastUpdatedAt: toIsoString('lastUpdatedAt' in session ? session.lastUpdatedAt : undefined),
  };
}

/** Stopped sessions stay in the list. */
export async function listBrowserSessions(
  context: AgentCoreContext,
  browserIdentifier: string,
): Promise<ToolSessionDto[]> {
  const sessions: ToolSessionDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .data()
      .send(new ListBrowserSessionsCommand({ browserIdentifier, nextToken }));
    sessions.push(...listOf(response.items).map(toSessionDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return sessions;
}

export async function startBrowserSession(
  context: AgentCoreContext,
  browserIdentifier: string,
  { name, timeoutSeconds }: StartSessionInput,
): Promise<{ id: string }> {
  const { sessionId } = await context.data().send(
    new StartBrowserSessionCommand({
      browserIdentifier,
      name,
      sessionTimeoutSeconds: timeoutSeconds,
    }),
  );
  return { id: sessionId ?? '' };
}

export async function stopBrowserSession(
  context: AgentCoreContext,
  browserIdentifier: string,
  sessionId: string,
): Promise<void> {
  await context.data().send(new StopBrowserSessionCommand({ browserIdentifier, sessionId }));
}

/** Stopped sessions stay in the list. */
export async function listCodeInterpreterSessions(
  context: AgentCoreContext,
  codeInterpreterIdentifier: string,
): Promise<ToolSessionDto[]> {
  const sessions: ToolSessionDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .data()
      .send(new ListCodeInterpreterSessionsCommand({ codeInterpreterIdentifier, nextToken }));
    sessions.push(...listOf(response.items).map(toSessionDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return sessions;
}

export async function getCodeInterpreterSession(
  context: AgentCoreContext,
  codeInterpreterIdentifier: string,
  sessionId: string,
): Promise<CodeInterpreterSessionDto> {
  const session = await context
    .data()
    .send(new GetCodeInterpreterSessionCommand({ codeInterpreterIdentifier, sessionId }));
  return { ...toSessionDto(session), timeoutSeconds: session.sessionTimeoutSeconds ?? null };
}

export async function startCodeInterpreterSession(
  context: AgentCoreContext,
  codeInterpreterIdentifier: string,
  { name, timeoutSeconds }: StartSessionInput,
): Promise<{ id: string }> {
  const { sessionId } = await context.data().send(
    new StartCodeInterpreterSessionCommand({
      codeInterpreterIdentifier,
      name,
      sessionTimeoutSeconds: timeoutSeconds,
    }),
  );
  return { id: sessionId ?? '' };
}

export async function stopCodeInterpreterSession(
  context: AgentCoreContext,
  codeInterpreterIdentifier: string,
  sessionId: string,
): Promise<void> {
  await context
    .data()
    .send(new StopCodeInterpreterSessionCommand({ codeInterpreterIdentifier, sessionId }));
}

/** Code that was not run has no structured content, only the text that says why. */
function toCodeResultDto(result: CodeInterpreterResult): CodeResultDto {
  const details = result.structuredContent;
  const isError = result.isError ?? false;
  if (!details) {
    const text = listOf(result.content)
      .map((block) => block.text ?? '')
      .join('\n');
    return {
      output: isError ? '' : text,
      errorOutput: isError ? text : '',
      exitCode: null,
      durationMs: null,
      isError,
    };
  }
  return {
    output: details.stdout ?? '',
    errorOutput: details.stderr ?? '',
    exitCode: details.exitCode ?? null,
    durationMs: details.executionTime ?? null,
    isError,
  };
}

/** The variables and files of a session stay from one run to the next. */
export async function runCode(
  context: AgentCoreContext,
  codeInterpreterIdentifier: string,
  sessionId: string,
  { language, code }: RunCodeInput,
): Promise<CodeResultDto> {
  const target = { codeInterpreterIdentifier, sessionId };
  const response = await context.data().send(
    new InvokeCodeInterpreterCommand(
      language === 'SHELL'
        ? { ...target, name: 'executeCommand', arguments: { command: code } }
        : {
            ...target,
            name: 'executeCode',
            arguments: { code, language: language === 'PYTHON' ? 'python' : 'javascript' },
          },
    ),
  );
  let result: CodeInterpreterResult = { content: [] };
  for await (const event of response.stream ?? []) {
    if (event.result) result = event.result;
  }
  return toCodeResultDto(result);
}
