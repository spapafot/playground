import Alert from '@cloudscape-design/components/alert';

import type { EmptySync } from './sync-failures';

function describeSync({ dataSourceName, deletedCount }: EmptySync): string {
  const found = `${dataSourceName}: The last sync found no files`;
  if (deletedCount === 0) return `${found}.`;
  const documents = deletedCount === 1 ? '1 document' : `${deletedCount} documents`;
  return `${found} and deleted ${documents} from the Knowledge Base.`;
}

/**
 * A sync that finds nothing ends as complete and removes what earlier syncs added, for example
 * after a typing error in the S3 URI. Mount it only when there is such a sync.
 */
export function EmptySyncsAlert({ syncs }: { syncs: readonly EmptySync[] }) {
  return (
    <Alert type="warning" header="No files found in the last sync">
      <ul>
        {syncs.map((sync) => (
          <li key={sync.dataSourceId}>{describeSync(sync)}</li>
        ))}
      </ul>
      Check that the bucket of the data source exists and has files at the S3 URI. Then sync again.
    </Alert>
  );
}
