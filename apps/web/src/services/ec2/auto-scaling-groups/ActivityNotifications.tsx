import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { FormModal } from '../../../components/FormModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { snsPaths } from '../../sns/sns-paths';
import { hasErrors } from './asg-forms';
import { notificationTypesLabel } from './asg-format';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import { useGroupMutation, useGroupNotifications } from './auto-scaling-groups-queries';
import type { AutoScalingGroupSummary, GroupNotification } from './auto-scaling-groups-types';
import {
  createNotificationDraft,
  toNotification,
  validateNotification,
  type NotificationDraft,
} from './notification-draft';
import { NotificationFields } from './NotificationFields';
import { useGroupDialogChange } from './use-group-change';

function topicNameOf(topicArn: string): string {
  return topicArn.split(':').at(-1) ?? topicArn;
}

// Kept outside the component: the table compares the sorting functions by identity
const COLUMNS: TableProps.ColumnDefinition<GroupNotification>[] = [
  {
    id: 'topic',
    header: 'Send to',
    cell: (notification) => (
      <RouterLink href={snsPaths.topic(notification.topicArn)}>
        {topicNameOf(notification.topicArn)}
      </RouterLink>
    ),
    sortingField: 'topicArn',
    isRowHeader: true,
  },
  {
    id: 'events',
    header: 'On instance action',
    cell: (notification) => notificationTypesLabel(notification.types),
  },
];

interface NotificationModalProps {
  groupName: string;
  /** Left out for a new notification. */
  notification?: GroupNotification;
  usedTopicArns: readonly string[];
  onDismiss: () => void;
}

function NotificationModal({
  groupName,
  notification,
  usedTopicArns,
  onDismiss,
}: NotificationModalProps) {
  const isEdit = notification !== undefined;
  const [loaded] = useState<NotificationDraft>(() => notification ?? createNotificationDraft());
  const [draft, setDraft] = useState(loaded);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const {
    save,
    isSaving,
    error: saveError,
  } = useGroupDialogChange({
    change: (input: GroupNotification) =>
      isEdit
        ? autoScalingGroupsApi.updateNotification(groupName, {
            topicArn: input.topicArn,
            addedTypes: input.types.filter((type) => !loaded.types.includes(type)),
            removedTypes: loaded.types.filter((type) => !input.types.includes(type)),
          })
        : autoScalingGroupsApi.createNotification(groupName, input),
    success: `Successfully ${isEdit ? 'updated' : 'created'} the notification for ${topicNameOf(draft.topicArn ?? '')}.`,
    failure: `Failed to ${isEdit ? 'update' : 'create'} the notification`,
    onDone: onDismiss,
  });
  const errors = validateNotification(draft, isEdit ? [] : usedTopicArns);

  function submit(): void {
    setIsSubmitted(true);
    if (!hasErrors(errors)) save(toNotification(draft));
  }

  return (
    <FormModal
      header={isEdit ? 'Edit notification' : 'Create notification'}
      size="large"
      saveLabel={isEdit ? 'Update' : 'Create'}
      saving={isSaving}
      error={saveError}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <NotificationFields
        draft={draft}
        errors={isSubmitted ? errors : {}}
        isTopicFixed={isEdit}
        onChange={setDraft}
      />
    </FormModal>
  );
}

type OpenDialog = { type: 'create' } | { type: 'edit' | 'delete'; notification: GroupNotification };

/** "Activity notifications" of the Activity tab: the SNS topics that hear about launches. */
export function ActivityNotifications({ group }: { group: AutoScalingGroupSummary }) {
  const notifications = useGroupNotifications(group.name);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const deletion = useGroupMutation((topicArn: string) =>
    autoScalingGroupsApi.deleteNotification(group.name, topicArn),
  );
  const close = () => setDialog(null);

  return (
    <>
      <ResourceTable
        title="Activity notifications"
        variant="container"
        query={notifications}
        getKey={(notification) => notification.topicArn}
        getName={(notification) => topicNameOf(notification.topicArn)}
        getSearchTexts={(notification) => [
          notification.topicArn,
          notificationTypesLabel(notification.types),
        ]}
        columnDefinitions={COLUMNS}
        emptyTitle="No notifications"
        emptyDescription="This Auto Scaling group sends no notifications."
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <ButtonDropdown
              items={[
                { id: 'edit', text: 'Edit', disabled: !selected },
                { id: 'delete', text: 'Delete', disabled: !selected },
              ]}
              onItemClick={({ detail }) => {
                if (selected) {
                  setDialog({ type: detail.id as 'edit' | 'delete', notification: selected });
                }
              }}
            >
              Actions
            </ButtonDropdown>
            <Button onClick={() => setDialog({ type: 'create' })}>Create notification</Button>
          </SpaceBetween>
        )}
      />
      {dialog?.type === 'create' && (
        <NotificationModal
          groupName={group.name}
          usedTopicArns={(notifications.data ?? []).map((item) => item.topicArn)}
          onDismiss={close}
        />
      )}
      {dialog?.type === 'edit' && (
        <NotificationModal
          groupName={group.name}
          notification={dialog.notification}
          usedTopicArns={[]}
          onDismiss={close}
        />
      )}
      {dialog?.type === 'delete' && (
        <DeleteResourceModal
          resourceType="notification"
          name={topicNameOf(dialog.notification.topicArn)}
          deletion={deletion}
          variables={dialog.notification.topicArn}
          onDismiss={close}
        >
          The topic itself stays.
        </DeleteResourceModal>
      )}
    </>
  );
}
