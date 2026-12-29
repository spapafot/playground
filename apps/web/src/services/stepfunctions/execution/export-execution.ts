import { downloadTextFile } from '../../../utils/download-text-file';
import { stepFunctionsApi } from '../stepfunctions-api';
import type { ExecutionDetail, ExecutionEvent } from '../stepfunctions-types';

const JSON_MIME_TYPE = 'application/json';

/** Saves an execution with all its events, also those that the page has not loaded, as JSON. */
export async function exportExecution(
  stateMachineName: string,
  execution: ExecutionDetail,
): Promise<void> {
  const events: ExecutionEvent[] = [];
  let nextToken: string | undefined;
  do {
    const page = await stepFunctionsApi.listEvents(stateMachineName, execution.name, nextToken);
    events.push(...page.events);
    nextToken = page.nextToken ?? undefined;
  } while (nextToken !== undefined);
  const content = JSON.stringify({ execution, events }, null, 2);
  downloadTextFile(`${execution.name}.json`, content, JSON_MIME_TYPE);
}
