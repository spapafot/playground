import { useCollection } from '@cloudscape-design/collection-hooks';
import Badge from '@cloudscape-design/components/badge';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatTimeAgo } from '../iam-format';
import {
  useDeletePolicyVersions,
  usePolicyVersions,
  useSetDefaultPolicyVersion,
} from '../iam-queries';
import type { PolicySummary, PolicyVersionSummary } from '../iam-types';
import { useProtectedReasons } from '../protected-entities/protected-entities';

const RESOURCE_LABEL = 'versions';
const VERSIONS_DESCRIPTION =
  'Each time you update a policy, you create a new version. You can have up to 5 versions of a ' +
  'customer managed policy.';
const VERSION_ID_PREFIX = 'v';

/** "v2" reads "Version 2" in the console. */
export function formatVersionLabel(versionId: string): string {
  return versionId.startsWith(VERSION_ID_PREFIX)
    ? `Version ${versionId.slice(VERSION_ID_PREFIX.length)}`
    : versionId;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<PolicyVersionSummary>[] = [
  {
    id: 'versionId',
    header: 'Policy version',
    cell: (version) => (
      <SpaceBetween direction="horizontal" size="xs">
        <span>{formatVersionLabel(version.versionId)}</span>
        {version.isDefaultVersion && <Badge color="blue">Default</Badge>}
      </SpaceBetween>
    ),
    sortingField: 'versionId',
    isRowHeader: true,
  },
  {
    id: 'createDate',
    header: 'Creation time',
    cell: (version) => formatTimeAgo(version.createDate),
    sortingField: 'createDate',
  },
];

interface DeleteVersionsModalProps {
  policy: PolicySummary;
  versionIds: string[];
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture: confirms "Delete" of non-default versions. */
function DeleteVersionsModal({
  policy,
  versionIds,
  onDismiss,
  onDeleted,
}: DeleteVersionsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteVersions = useDeletePolicyVersions(policy.arn);
  const labels = versionIds.map(formatVersionLabel).join(', ');

  function submit(): void {
    deleteVersions.mutate(versionIds, {
      onSuccess: ({ succeeded, failures }) => {
        if (succeeded.length > 0) {
          const deleted = succeeded.map(formatVersionLabel).join(', ');
          notify({ type: 'success', content: `Deleted ${deleted} of ${policy.policyName}.` });
        }
        for (const { item, error } of failures) {
          reportError(error, `Failed to delete ${formatVersionLabel(item)}`);
        }
        onDeleted();
      },
      onError: (error) => reportError(error, 'Failed to delete policy versions'),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header="Delete policy versions?"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={deleteVersions.isPending} onClick={submit}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Delete {labels} of <b>{policy.policyName}</b>? This action cannot be undone.
    </Modal>
  );
}

/** The "Versions of this policy" table of the policy Policy versions tab. */
export function PolicyVersionsTab({ policy }: { policy: PolicySummary }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: versions, error, isPending, refetch } = usePolicyVersions(policy.arn);
  const setDefaultVersion = useSetDefaultPolicyVersion(policy.arn);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  // AWS managed policies are versioned by AWS only
  const isEditable = policy.type === 'Customer managed';
  const lockedReason = useProtectedReasons().policy(policy.arn);

  const { items, actions, collectionProps, paginationProps } = useCollection(versions ?? [], {
    pagination: { pageSize },
    sorting: {
      defaultState: { sortingColumn: { sortingField: 'createDate' }, isDescending: true },
    },
    selection: { trackBy: 'versionId' },
  });
  const selected = collectionProps.selectedItems ?? [];
  const [firstSelected] = selected;

  function setAsDefault(versionId: string): void {
    setDefaultVersion.mutate(versionId, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `${formatVersionLabel(versionId)} is now the default version.`,
        });
        actions.setSelectedItems([]);
      },
      onError: (setError) => reportError(setError, 'Failed to set the default version'),
    });
  }

  return (
    <SpaceBetween size="s">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        selectionType="multi"
        trackBy="versionId"
        isItemDisabled={(version) => version.isDefaultVersion || !isEditable}
        variant="container"
        loading={isPending}
        loadingText="Loading versions"
        ariaLabels={{
          selectionGroupLabel: 'Version selection',
          allItemsSelectionLabel: () => 'Select all versions',
          itemSelectionLabel: (_selection, version) =>
            `Select ${formatVersionLabel(version.versionId)}`,
          tableLabel: 'Versions of this policy',
        }}
        header={
          <Header
            counter={`(${versions?.length ?? 0})`}
            info={<InfoLink topic="Versions of this policy" />}
            description={VERSIONS_DESCRIPTION}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={selected.length !== 1 || lockedReason !== undefined}
                  disabledReason={lockedReason}
                  loading={setDefaultVersion.isPending}
                  onClick={() => firstSelected && setAsDefault(firstSelected.versionId)}
                >
                  Set as default
                </Button>
                <Button disabled={selected.length === 0} onClick={() => setIsDeleteModalOpen(true)}>
                  Delete
                </Button>
              </SpaceBetween>
            }
          >
            Versions of this policy
          </Header>
        }
        empty={<EmptyState title="No resources" description="No versions to display." />}
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {isDeleteModalOpen && (
        <DeleteVersionsModal
          policy={policy}
          versionIds={selected.map((version) => version.versionId)}
          onDismiss={() => setIsDeleteModalOpen(false)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
