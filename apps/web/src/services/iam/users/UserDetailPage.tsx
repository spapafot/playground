import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { IamTagsTab } from '../components/IamTagsTab';
import { PermissionsPoliciesTable } from '../components/PermissionsPoliciesTable';
import { PermissionsBoundarySection } from '../permissions-boundary/PermissionsBoundarySection';
import { useProtectedReasons } from '../protected-entities/protected-entities';
import { useTabParam } from '../components/use-tab-param';
import { formatIamDate } from '../iam-format';
import { iamPaths } from '../iam-paths';
import { useSetUserTags, useUser } from '../iam-queries';
import type { UserDetail } from '../iam-types';
import { SecurityCredentialsTab } from '../user-credentials/SecurityCredentialsTab';
import { DeleteUsersModal } from './DeleteUsersModal';
import { UserGroupsTab } from './UserGroupsTab';
import { LastAccessedTab } from '../last-accessed/LastAccessedTab';

const USER_TAB_IDS = ['permissions', 'groups', 'tags', 'security-credentials', 'last-accessed'];
const SUMMARY_COLUMNS = 3;

function accessKeyItems(user: UserDetail): KeyValuePairsProps.Pair[] {
  if (user.accessKeys.length === 0) {
    return [
      {
        label: 'Access key 1',
        value: (
          <RouterLink href={iamPaths.createAccessKey(user.userName)}>Create access key</RouterLink>
        ),
      },
    ];
  }
  return user.accessKeys.map((key, index) => ({
    label: `Access key ${index + 1}`,
    value: `${key.accessKeyId} - ${key.status}`,
  }));
}

/** Read column by column, as in the console: identity, console access, access keys. */
function UserSummary({ user }: { user: UserDetail }) {
  return (
    <Container header={<Header variant="h2">Summary</Header>}>
      <KeyValuePairs
        columns={SUMMARY_COLUMNS}
        items={[
          {
            type: 'group',
            items: [
              { label: 'ARN', value: <CopyableValue label="ARN" value={user.arn} /> },
              { label: 'Created', value: formatIamDate(user.createDate) },
            ],
          },
          {
            type: 'group',
            items: [
              { label: 'Console access', value: user.consoleAccess ? 'Enabled' : 'Disabled' },
              { label: 'Last console sign-in', value: EMPTY_VALUE },
            ],
          },
          { type: 'group', items: accessKeyItems(user) },
        ]}
      />
    </Container>
  );
}

function UserTabs({ user }: { user: UserDetail }) {
  const [activeTabId, setActiveTabId] = useTabParam(USER_TAB_IDS);
  const setUserTags = useSetUserTags(user.userName);
  const lockedReason = useProtectedReasons().user(user.userName);
  const tabs: TabsProps.Tab[] = [
    {
      id: 'permissions',
      label: 'Permissions',
      content: (
        <SpaceBetween size="l">
          <PermissionsPoliciesTable
            kind="user"
            name={user.userName}
            arn={user.arn}
            description="Permissions are defined by policies attached to the user directly or through groups."
            thirdColumn="attachedVia"
            lockedReason={lockedReason}
          />
          <PermissionsBoundarySection
            kind="user"
            name={user.userName}
            boundaryArn={user.permissionsBoundaryArn}
            lockedReason={lockedReason}
          />
        </SpaceBetween>
      ),
    },
    {
      id: 'groups',
      label: 'Groups',
      content: <UserGroupsTab user={user} lockedReason={lockedReason} />,
    },
    { id: 'tags', label: 'Tags', content: <IamTagsTab tags={user.tags} saveTags={setUserTags} /> },
    {
      id: 'security-credentials',
      label: 'Security credentials',
      content: <SecurityCredentialsTab userName={user.userName} />,
    },
    {
      id: 'last-accessed',
      label: 'Last Accessed',
      content: <LastAccessedTab arn={user.arn} entity="user" />,
    },
  ];

  return (
    <Tabs
      ariaLabel="User settings"
      tabs={tabs}
      activeTabId={activeTabId}
      onChange={({ detail }) => setActiveTabId(detail.activeTabId)}
    />
  );
}

export function UserDetailPage() {
  const { name: userName = '' } = useParams();
  const navigate = useNavigate();
  const { data: user, error, isPending, refetch } = useUser(userName);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const deleteLockedReason = useProtectedReasons().user(userName);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="User not found"
        message={`The user ${userName} does not exist.`}
        backHref={iamPaths.users}
        backText="Go to IAM users"
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic={userName} />}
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
          {userName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert error={error} resourceLabel="user" onRetry={() => void refetch()} />
        )}
        {isPending && <LoadingState text="Loading user" />}
        {user && <UserSummary user={user} />}
        {user && <UserTabs user={user} />}
      </SpaceBetween>
      {isDeleteModalOpen && (
        <DeleteUsersModal
          users={[{ userName, passwordLastUsed: user?.passwordLastUsed ?? null }]}
          onDismiss={() => setIsDeleteModalOpen(false)}
          onDeleted={() => navigate(iamPaths.users)}
        />
      )}
    </ContentLayout>
  );
}
