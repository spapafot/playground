import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { CopyableValue } from '../../../../components/CopyableValue';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { versionLabel } from '../safeguards-format';
import { useCreatePolicyVersion, usePolicyVersions } from '../safeguards-queries';
import type { Policy } from '../safeguards-types';

const COLUMNS: TableProps.ColumnDefinition<Policy>[] = [
  {
    id: 'version',
    header: 'Version',
    cell: (version) => versionLabel(version.version),
    isRowHeader: true,
  },
  {
    id: 'arn',
    header: 'ARN',
    cell: (version) => <CopyableValue label="ARN" value={version.arn} />,
  },
  {
    id: 'createdAt',
    header: 'Creation time',
    cell: (version) => formatDateTime(version.createdAt),
  },
];

/**
 * The policy's versions, built without a capture. "Create version" snapshots the DRAFT with the
 * definition hash the page shows; a stale one answers 409.
 */
export function PolicyVersionsTable({ policy }: { policy: Policy }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: versions, error, isPending, refetch } = usePolicyVersions(policy.id);
  const createVersion = useCreatePolicyVersion(policy.id);

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="versions" onRetry={() => void refetch()} />
    );
  }

  function create(): void {
    if (!policy.definitionHash) return;
    createVersion.mutate(policy.definitionHash, {
      onSuccess: (version) =>
        notify({
          type: 'success',
          content: `Version ${version.version} of ${policy.name} created.`,
        }),
      onError: (createError) => reportError(createError, 'Failed to create version'),
    });
  }

  return (
    <Table
      items={versions ?? []}
      columnDefinitions={COLUMNS}
      loading={isPending}
      loadingText="Loading versions"
      ariaLabels={{ tableLabel: 'Versions' }}
      header={
        <Header
          counter={`(${versions?.length ?? 0})`}
          description="A version is a snapshot of the working draft that a guardrail can use."
          actions={
            <DoubleClickGuard>
              <Button
                disabled={!policy.definitionHash}
                loading={createVersion.isPending}
                onClick={create}
              >
                Create version
              </Button>
            </DoubleClickGuard>
          }
        >
          Versions
        </Header>
      }
      empty={
        <Box textAlign="center" color="inherit">
          <b>No versions</b>
          <Box variant="p" color="inherit">
            Create a version to use this policy in a guardrail.
          </Box>
        </Box>
      }
    />
  );
}
