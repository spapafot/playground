/** "execution order-17" or "3 executions", for messages about one or more of them. */
export function executionsText(executionNames: readonly string[]): string {
  return executionNames.length === 1
    ? `execution ${executionNames[0]}`
    : `${executionNames.length} executions`;
}
