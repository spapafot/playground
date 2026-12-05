import { formatJsonText } from '../lambda-format';
import type { InvocationResult } from '../lambda-types';

const LOG_TAIL_NOTE = 'The area below shows the last 4 KB of the execution log.';

/**
 * The text of the console's "Execution Results" output after Test, in the same order:
 * status, event name, response, the log tail and the request ID.
 */
export function formatExecutionOutput(result: InvocationResult, eventName: string): string {
  const lines = [
    `Status: ${result.functionError ? 'Failed' : 'Succeeded'}`,
    `Test Event Name: ${eventName}`,
    '',
    'Response:',
    result.payload ? formatJsonText(result.payload) : 'null',
  ];
  if (result.logTail !== null) {
    lines.push('', LOG_TAIL_NOTE, '', 'Function Logs:', result.logTail.trimEnd());
  }
  if (result.requestId) {
    lines.push('', `Request ID: ${result.requestId}`);
  }
  return lines.join('\n');
}

/** The file the handler setting points at: "index.handler" -> "index.mjs" or "index.js". */
export function findHandlerFile(handler: string | null, paths: string[]): string | undefined {
  const moduleName = handler ? handler.slice(0, handler.lastIndexOf('.')) : '';
  return (
    paths.find((path) => path.replace(/\.[^./]+$/, '') === moduleName) ??
    paths.find((path) => !path.includes('/')) ??
    paths[0]
  );
}
