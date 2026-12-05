import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { InfoLink } from '../../../../components/InfoLink';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatCognitoDateTime } from '../../cognito-format';
import { formatValue } from '../user-format';
import { usersGroupsPaths } from '../users-groups-paths';
import { useGroup } from '../users-groups-queries';
import type { CognitoGroup } from '../users-groups-types';
import { DeleteGroupModal } from './DeleteGroupModal';
import { GroupMembersTable } from './GroupMembersTable';

const COLUMNS = 3;

function GroupInformation({ poolId, group }: { poolId: string; group: CognitoGroup }) {
  const navigate = useNavigate();
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Group information" />}
          actions={
            <Button
              ariaLabel="Edit group information"
              onClick={() => navigate(usersGroupsPaths.editGroup(poolId, group.groupName))}
            >
              Edit
            </Button>
          }
        >
          Group information
        </Header>
      }
    >
      <KeyValuePairs
        columns={COLUMNS}
        items={[
          { label: 'Group name', value: group.groupName },
          { label: 'Description', value: formatValue(group.description) },
          {
            label: 'IAM role ARN',
            value: group.roleArn ? (
              <CopyableValue label="IAM role ARN" value={group.roleArn} />
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'Precedence', value: formatValue(group.precedence) },
          { label: 'Created time', value: formatCognitoDateTime(group.creationDate) },
          { label: 'Last updated time', value: formatCognitoDateTime(group.lastModifiedDate) },
        ]}
      />
    </Container>
  );
}

/** The group details page (built without a capture, from the spec's convention). */
export function GroupDetailPage() {
  const { poolId = '', groupName = '' } = useParams();
  const navigate = useNavigate();
  const group = useGroup(poolId, groupName);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  if (isNotFound(group.error)) {
    return (
      <NotFoundState
        title="Group not found"
        message={`The group ${groupName} does not exist in this user pool.`}
        backHref={usersGroupsPaths.groups(poolId)}
        backText="Go to Groups"
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Group details" />}
          actions={<Button onClick={() => setIsDeleteModalOpen(true)}>Delete group</Button>}
        >
          {groupName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {group.error && (
          <ResourceErrorAlert
            error={group.error}
            resourceLabel="group"
            onRetry={() => void group.refetch()}
          />
        )}
        {group.isPending && <LoadingState text="Loading group" />}
        {group.data && <GroupInformation poolId={poolId} group={group.data} />}
        {group.data && <GroupMembersTable poolId={poolId} groupName={groupName} />}
      </SpaceBetween>
      {isDeleteModalOpen && (
        <DeleteGroupModal
          poolId={poolId}
          groupName={groupName}
          onDismiss={() => setIsDeleteModalOpen(false)}
          onDeleted={() => navigate(usersGroupsPaths.groups(poolId))}
        />
      )}
    </ContentLayout>
  );
}
