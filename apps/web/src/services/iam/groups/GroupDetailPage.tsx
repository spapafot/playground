import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { PermissionsPoliciesTable } from '../components/PermissionsPoliciesTable';
import { useTabParam } from '../components/use-tab-param';
import { formatIamDate } from '../iam-format';
import { iamPaths } from '../iam-paths';
import { useGroup } from '../iam-queries';
import type { GroupSummary } from '../iam-types';
import { useProtectedReasons } from '../protected-entities/protected-entities';
import { DeleteGroupsModal } from './DeleteGroupsModal';
import { EditGroupModal } from './EditGroupModal';
import { GroupUsersTab } from './GroupUsersTab';
import { LastAccessedTab } from '../last-accessed/LastAccessedTab';

const GROUP_TAB_IDS = ['users', 'permissions', 'access-advisor'];
const SUMMARY_COLUMNS = 3;

function GroupSummaryContainer({ group }: { group: GroupSummary }) {
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button
              ariaLabel={`Edit group summary for ${group.groupName}`}
              onClick={() => setIsEditModalOpen(true)}
            >
              Edit
            </Button>
          }
        >
          Summary
        </Header>
      }
    >
      <KeyValuePairs
        columns={SUMMARY_COLUMNS}
        items={[
          { label: 'User group name', value: group.groupName },
          { label: 'Creation time', value: formatIamDate(group.createDate) },
          { label: 'ARN', value: <CopyableValue label="ARN" value={group.arn} /> },
        ]}
      />
      {isEditModalOpen && (
        <EditGroupModal groupName={group.groupName} onDismiss={() => setIsEditModalOpen(false)} />
      )}
    </Container>
  );
}

function GroupTabs({ group }: { group: GroupSummary }) {
  const [activeTabId, setActiveTabId] = useTabParam(GROUP_TAB_IDS);
  const lockedReason = useProtectedReasons().group(group.groupName);
  return (
    <Tabs
      ariaLabel="User group settings"
      activeTabId={activeTabId}
      onChange={({ detail }) => setActiveTabId(detail.activeTabId)}
      tabs={[
        {
          id: 'users',
          label: `Users (${group.userNames.length})`,
          content: <GroupUsersTab group={group} />,
        },
        {
          id: 'permissions',
          label: 'Permissions',
          content: (
            <PermissionsPoliciesTable
              kind="group"
              name={group.groupName}
              arn={group.arn}
              description="You can attach up to 10 managed policies."
              thirdColumn="attachedEntities"
              lockedReason={lockedReason}
            />
          ),
        },
        {
          id: 'access-advisor',
          label: 'Access Advisor',
          content: <LastAccessedTab arn={group.arn} entity="user group" />,
        },
      ]}
    />
  );
}

export function GroupDetailPage() {
  const { name: groupName = '' } = useParams();
  const navigate = useNavigate();
  const { data: group, error, isPending, refetch } = useGroup(groupName);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const deleteLockedReason = useProtectedReasons().group(groupName);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="User group not found"
        message={`The user group ${groupName} does not exist.`}
        backHref={iamPaths.groups}
        backText="Go to IAM user groups"
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic={groupName} />}
          actions={
            <Button
              disabled={deleteLockedReason !== undefined}
              disabledReason={deleteLockedReason}
              onClick={() => setIsDeleteModalOpen(true)}
            >
              Delete
            </Button>
          }
        >
          {groupName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="user group"
            onRetry={() => void refetch()}
          />
        )}
        {isPending && <LoadingState text="Loading user group" />}
        {group && <GroupSummaryContainer group={group} />}
        {group && <GroupTabs group={group} />}
      </SpaceBetween>
      {isDeleteModalOpen && (
        <DeleteGroupsModal
          groupNames={[groupName]}
          onDismiss={() => setIsDeleteModalOpen(false)}
          onDeleted={() => navigate(iamPaths.groups)}
        />
      )}
    </ContentLayout>
  );
}
