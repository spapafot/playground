import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { isChangedSinceOpened } from '../../../api/client';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { DeleteResourceModal } from '../shared/DeleteResourceModal';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import { directoryBucketPaths } from './directory-buckets-paths';
import {
  useDirectoryLifecycleRules,
  useChangeDirectoryLifecycleRules,
} from './directory-buckets-queries';
import { describeRuleScope, type DirectoryLifecycleRule } from './lifecycle-rule-form';

function formatDays(days: number | null, suffix: string): string {
  if (days === null) return EMPTY_VALUE;
  return `${days} ${days === 1 ? 'day' : 'days'} ${suffix}`;
}

export function LifecycleRulesTable({ bucketName }: { bucketName: string }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const query = useDirectoryLifecycleRules(bucketName);
  const reportError = useReportError();
  const changeRules = useChangeDirectoryLifecycleRules(bucketName);
  const [deletedRuleId, setDeletedRuleId] = useState<string | null>(null);
  const rules = query.data ?? [];
  const createPath = directoryBucketPaths.createLifecycleRule(bucketName);

  function setEnabled(rule: DirectoryLifecycleRule, isEnabled: boolean): void {
    const changed = rules.map((old) => (old.id === rule.id ? { ...old, isEnabled } : old));
    changeRules.mutate(
      { rules: changed, loaded: rules },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Successfully ${isEnabled ? 'enabled' : 'disabled'} lifecycle rule "${rule.id}"`,
          }),
        onError: (error) => {
          if (isChangedSinceOpened(error)) {
            notify({
              type: 'error',
              header: `Lifecycle rule "${rule.id}" changed since you opened this page`,
              content:
                'Nothing was saved. This page now shows the current rules. Check them and try again.',
            });
            return;
          }
          reportError(
            error,
            `Failed to ${isEnabled ? 'enable' : 'disable'} lifecycle rule "${rule.id}"`,
          );
        },
      },
    );
  }

  function openDelete(rule: DirectoryLifecycleRule): void {
    // Otherwise the dialog opens with the error of the last try
    changeRules.reset();
    setDeletedRuleId(rule.id);
  }

  function renderActions(selected: DirectoryLifecycleRule | undefined) {
    return (
      <SpaceBetween direction="horizontal" size="xs">
        <Button
          disabled={!selected}
          onClick={() =>
            selected && navigate(directoryBucketPaths.editLifecycleRule(bucketName, selected.id))
          }
        >
          Edit
        </Button>
        <Button disabled={!selected} onClick={() => selected && openDelete(selected)}>
          Delete
        </Button>
        <ButtonDropdown
          disabled={!selected}
          // Unlike a disabled button, a loading one keeps the keyboard focus
          loading={changeRules.isPending}
          items={[
            { id: 'enable', text: 'Enable', disabled: selected?.isEnabled },
            { id: 'disable', text: 'Disable', disabled: !selected?.isEnabled },
          ]}
          onItemClick={({ detail }) => selected && setEnabled(selected, detail.id === 'enable')}
        >
          Actions
        </ButtonDropdown>
        <Button variant="primary" onClick={() => navigate(createPath)}>
          Create lifecycle rule
        </Button>
      </SpaceBetween>
    );
  }

  return (
    <>
      <S3ResourceTable
        title="Lifecycle rules"
        resourceLabel="lifecycle rules"
        description="Use lifecycle rules to define actions you want Amazon S3 to take during an object's lifetime, such as deleting expired objects and incomplete multipart uploads."
        query={query}
        itemKey={(rule) => rule.id}
        filterPlaceholder="Find lifecycle rules by name"
        emptyDescription="There are no lifecycle rules for this bucket."
        emptyAction={<Button onClick={() => navigate(createPath)}>Create lifecycle rule</Button>}
        defaultSortingField="id"
        renderActions={renderActions}
        columnDefinitions={[
          {
            id: 'id',
            header: 'Lifecycle rule name',
            cell: ({ id }) => id,
            sortingField: 'id',
            isRowHeader: true,
          },
          {
            id: 'status',
            header: 'Status',
            cell: ({ isEnabled }) =>
              isEnabled ? (
                <StatusIndicator type="success">Enabled</StatusIndicator>
              ) : (
                <StatusIndicator type="stopped">Disabled</StatusIndicator>
              ),
          },
          { id: 'scope', header: 'Scope', cell: describeRuleScope },
          {
            id: 'expiration',
            header: 'Expire current versions of objects',
            cell: ({ expirationDays }) => formatDays(expirationDays, 'after object creation'),
          },
          {
            id: 'abort',
            header: 'Delete incomplete multipart uploads',
            cell: ({ abortIncompleteUploadDays }) =>
              formatDays(abortIncompleteUploadDays, 'after initiation'),
          },
        ]}
      />
      {deletedRuleId !== null && (
        <DeleteResourceModal
          resourceType="lifecycle rule"
          resourceName={deletedRuleId}
          mutation={changeRules}
          input={{ rules: rules.filter((rule) => rule.id !== deletedRuleId), loaded: rules }}
          onDismiss={() => setDeletedRuleId(null)}
        >
          Objects that match this rule are no longer deleted by it.
        </DeleteResourceModal>
      )}
    </>
  );
}
