import { request } from '../../../api/client';
import { toolsApiPaths } from '../tools/tools-api';
import type {
  CodeResult,
  CodeSession,
  RunCodeInput,
  SessionTool,
  StartSessionInput,
  ToolSession,
} from './tool-sessions-types';

/** The API paths of the sessions, also used by the page tests. */
export const sessionApiPaths = {
  sessions: (tool: SessionTool, toolId: string) =>
    `${tool === 'browser' ? toolsApiPaths.browser(toolId) : toolsApiPaths.codeInterpreter(toolId)}/sessions`,
  session: (tool: SessionTool, toolId: string, sessionId: string) =>
    `${sessionApiPaths.sessions(tool, toolId)}/${encodeURIComponent(sessionId)}`,
};

export async function listSessions(tool: SessionTool, toolId: string): Promise<ToolSession[]> {
  const path = sessionApiPaths.sessions(tool, toolId);
  return (await request<{ sessions: ToolSession[] }>(path)).sessions;
}

export async function startSession(
  tool: SessionTool,
  toolId: string,
  input: StartSessionInput,
): Promise<{ id: string }> {
  const options = { method: 'POST', body: input } as const;
  const path = sessionApiPaths.sessions(tool, toolId);
  return (await request<{ session: { id: string } }>(path, options)).session;
}

export function stopSession(tool: SessionTool, toolId: string, sessionId: string): Promise<void> {
  return request<void>(`${sessionApiPaths.session(tool, toolId, sessionId)}/stop`, {
    method: 'POST',
  });
}

export async function getCodeSession(toolId: string, sessionId: string): Promise<CodeSession> {
  const path = sessionApiPaths.session('code-interpreter', toolId, sessionId);
  return (await request<{ session: CodeSession }>(path)).session;
}

export async function runCode(
  toolId: string,
  sessionId: string,
  input: RunCodeInput,
): Promise<CodeResult> {
  const path = `${sessionApiPaths.session('code-interpreter', toolId, sessionId)}/invocations`;
  return (await request<{ result: CodeResult }>(path, { method: 'POST', body: input })).result;
}
