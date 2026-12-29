import type { TableProps } from '@cloudscape-design/components/table';

import { CopyableValue } from '../../../../components/CopyableValue';
import { ResourceTable } from '../../../../components/ResourceTable';
import { formatDateTime } from '../../../../utils/format';
import { formatUtcOffset } from '../safeguards-format';
import { usePolicyVersions } from '../safeguards-queries';
import type { Policy } from '../safeguards-types';

// The table knows its sorting column by the function, so it has to be the same on every render
function compareVersions(first: Policy, second: Policy): number {
  return first.version.localeCompare(second.version, undefined, { numeric: true });
}

/** "ARN" is Playground's own: a guardrail that is made with the API names the version by it. */
function columnDefinitions(): TableProps.ColumnDefinition<Policy>[] {
  return [
    {
      id: 'version',
      header: 'Version ID',
      cell: ({ version }) => version,
      sortingComparator: compareVersions,
      isRowHeader: true,
      width: 160,
    },
    {
      id: 'createdAt',
      header: `Created (UTC${formatUtcOffset()})`,
      cell: ({ createdAt }) => formatDateTime(createdAt),
      width: 300,
    },
    { id: 'arn', header: 'ARN', cell: ({ arn }) => <CopyableValue label="ARN" value={arn} /> },
  ];
}

/** The "Saved Versions" tab: the versions of a policy and its working draft. */
export function PolicyVersionsTable({ policy }: { policy: Policy }) {
  const versions = usePolicyVersions(policy.id);
  return (
    <ResourceTable
      title="Saved versions"
      resourceLabel="versions"
      variant="container"
      hidesRefresh
      query={{ ...versions, data: versions.data && [...versions.data, policy] }}
      columnDefinitions={columnDefinitions()}
      getKey={({ version }) => version}
      getName={({ version }) => version}
      getSearchTexts={({ version, arn }) => [version, arn]}
      emptyTitle="No versions"
      emptyDescription="Save a version to use this policy in a guardrail."
    />
  );
}
