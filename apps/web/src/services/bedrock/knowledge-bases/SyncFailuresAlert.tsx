import Alert from '@cloudscape-design/components/alert';

import type { VectorStore } from './knowledge-bases-types';
import type { SyncFailure } from './sync-failures';

interface SyncFailuresAlertProps {
  failures: readonly SyncFailure[];
  vectorStore: VectorStore | null;
}

/**
 * A sync with failed files still ends as complete, and with a missing vector index all of them
 * fail. This says so without a click on the warnings. Mount it only when there are failures.
 */
export function SyncFailuresAlert({ failures, vectorStore }: SyncFailuresAlertProps) {
  return (
    <Alert type="warning" header="Files failed in the last sync">
      <ul>
        {failures.map(({ dataSourceId, dataSourceName, failedCount, reasons }) => (
          <li key={dataSourceId}>
            {`${dataSourceName}: ${failedCount === 1 ? '1 file' : `${failedCount} files`} failed. ${reasons}`}
          </li>
        ))}
      </ul>
      {vectorStore?.type === 'OPENSEARCH_SERVERLESS' &&
        `Check that the collection still exists and has the index ${vectorStore.indexName ?? ''}, and that its data access policy lets the service role write to it. Then sync again.`}
    </Alert>
  );
}
