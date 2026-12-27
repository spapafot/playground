import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { agentCoreKeys, useAgentCoreMutation } from '../agentcore-queries';
import {
  getCodeSession,
  listSessions,
  runCode,
  startSession,
  stopSession,
} from './tool-sessions-api';
import type {
  CodeResult,
  CodeSession,
  RunCodeInput,
  SessionTool,
  StartSessionInput,
  ToolSession,
} from './tool-sessions-types';

const SESSIONS_KEY = agentCoreKeys.area('tool-sessions');

export function useToolSessions(
  tool: SessionTool,
  toolId: string,
): UseQueryResult<ToolSession[], ApiError> {
  return useQuery<ToolSession[], ApiError>({
    queryKey: [...SESSIONS_KEY, tool, toolId, 'list'],
    queryFn: () => listSessions(tool, toolId),
  });
}

export function useCodeSession(
  toolId: string,
  sessionId: string,
): UseQueryResult<CodeSession, ApiError> {
  return useQuery<CodeSession, ApiError>({
    queryKey: [...SESSIONS_KEY, 'code-interpreter', toolId, 'details', sessionId],
    queryFn: () => getCodeSession(toolId, sessionId),
  });
}

export function useStartSession(tool: SessionTool, toolId: string) {
  return useAgentCoreMutation<{ id: string }, StartSessionInput>(
    (input) => startSession(tool, toolId, input),
    () => [[...SESSIONS_KEY, tool, toolId]],
  );
}

export function useStopSession(tool: SessionTool, toolId: string) {
  return useAgentCoreMutation<void, string>(
    (sessionId) => stopSession(tool, toolId, sessionId),
    () => [[...SESSIONS_KEY, tool, toolId]],
  );
}

/** Also reads the session again: a run fails when the session has ended in the meantime. */
export function useRunCode(toolId: string, sessionId: string) {
  return useAgentCoreMutation<CodeResult, RunCodeInput>(
    (input) => runCode(toolId, sessionId, input),
    () => [[...SESSIONS_KEY, 'code-interpreter', toolId]],
  );
}
