import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { InfoLink } from '../../../../components/InfoLink';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useUserPool } from '../../cognito-queries';
import { usersGroupsPaths } from '../users-groups-paths';
import { useUser } from '../users-groups-queries';
import { UserActions } from './UserActions';
import { UserAttributesTable } from './UserAttributesTable';
import { UserDevicesTable } from './UserDevicesTable';
import { UserEventHistory } from './UserEventHistory';
import { UserGroupsTable } from './UserGroupsTable';
import { UserInformation } from './UserInformation';
import { UserSessions } from './UserSessions';

/** The user details page (built without a capture, from the spec's convention). */
export function UserDetailPage() {
  const { poolId = '', userName = '' } = useParams();
  const user = useUser(poolId, userName);
  const pool = useUserPool(poolId);

  if (isNotFound(user.error)) {
    return (
      <NotFoundState
        title="User not found"
        message={`The user ${userName} does not exist in this user pool.`}
        backHref={usersGroupsPaths.users(poolId)}
        backText="Go to Users"
      />
    );
  }

  const error = user.error ?? pool.error;
  // The pool decides which sections show, so both must be loaded
  const loadedUser = pool.data ? user.data : undefined;
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="User details" />}
          actions={user.data && pool.data && <UserActions pool={pool.data} user={user.data} />}
        >
          {userName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="user"
            onRetry={() => {
              void user.refetch();
              void pool.refetch();
            }}
          />
        )}
        {(user.isPending || pool.isPending) && !error && <LoadingState text="Loading user" />}
        {/* Separate children, not a fragment: SpaceBetween only spaces its direct children */}
        {loadedUser && <UserInformation user={loadedUser} />}
        {loadedUser && <UserAttributesTable poolId={poolId} user={loadedUser} />}
        {loadedUser && <UserGroupsTable poolId={poolId} user={loadedUser} />}
        {loadedUser && pool.data?.deviceConfiguration && (
          <UserDevicesTable poolId={poolId} userName={loadedUser.userName} />
        )}
        {loadedUser && <UserSessions poolId={poolId} userName={loadedUser.userName} />}
        {loadedUser && pool.data && pool.data.threatProtection.standardAuthMode !== 'OFF' && (
          <UserEventHistory poolId={poolId} userName={loadedUser.userName} />
        )}
      </SpaceBetween>
    </ContentLayout>
  );
}
