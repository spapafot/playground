/** The kinds of tools that have sessions. */
export type SessionTool = 'browser' | 'code-interpreter';

export interface ToolSession {
  id: string;
  name: string | null;
  /** READY while it runs, TERMINATED after it was stopped or timed out. */
  status: string | null;
  createdAt: string | null;
  lastUpdatedAt: string | null;
}

export interface CodeSession extends ToolSession {
  timeoutSeconds: number | null;
}

export interface StartSessionInput {
  name?: string;
  timeoutSeconds: number;
}

export type RunLanguage = 'PYTHON' | 'JAVASCRIPT' | 'SHELL';

export interface RunCodeInput {
  language: RunLanguage;
  code: string;
}

export interface CodeResult {
  output: string;
  errorOutput: string;
  /** Null when the code was not run. */
  exitCode: number | null;
  durationMs: number | null;
  isError: boolean;
}
