import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatIamDate, formatSessionDuration, formatTimeAgo } from '../iam-format';
import { iamPaths } from '../iam-paths';
import { useRole } from '../iam-queries';
import type { RoleDetail } from '../iam-types';
import { DeleteRolesModal } from './DeleteRolesModal';
import { RoleTabs } from './RoleTabs';

const SUMMARY_COLUMNS = 2;

function RoleSummary({ role }: { role: RoleDetail }) {
  const items: KeyValuePairsProps.Item[] = [
    { label: 'Creation date', value: formatIamDate(role.createDate) },
    { label: 'ARN', value: <CopyableValue label="ARN" value={role.arn} /> },
    { label: 'Last activity', value: formatTimeAgo(role.lastUsedDate) },
    { label: 'Maximum session duration', value: formatSessionDuration(role.maxSessionDuration) },
  ];
  // The console edits the description from the Summary "Edit" page, which Playground leaves out
  if (role.description) items.push({ label: 'Description', value: role.description });

  return (
    <Container header={<Header variant="h2">Summary</Header>}>
      <KeyValuePairs columns={SUMMARY_COLUMNS} items={items} />
    </Container>
  );
}

export function RoleDetailPage() {
  const { name: roleName = '' } = useParams();
  const navigate = useNavigate();
  const { data: role, error, isPending, refetch } = useRole(roleName);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Role not found"
        message={`The role ${roleName} does not exist.`}
        backHref={iamPaths.roles}
        backText="Go to Roles"
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic={roleName} />}
          actions={<Button onClick={() => setIsDeleteModalOpen(true)}>Delete</Button>}
        >
          {roleName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert error={error} resourceLabel="role" onRetry={() => void refetch()} />
        )}
        {isPending && <LoadingState text="Loading role" />}
        {role && <RoleSummary role={role} />}
        {role && <RoleTabs role={role} />}
      </SpaceBetween>
      {isDeleteModalOpen && (
        <DeleteRolesModal
          roles={[{ roleName, lastUsedDate: role?.lastUsedDate ?? null }]}
          onDismiss={() => setIsDeleteModalOpen(false)}
          onDeleted={() => navigate(iamPaths.roles)}
        />
      )}
    </ContentLayout>
  );
}
