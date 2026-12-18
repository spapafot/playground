import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { ResourceGuard } from '../shared/ResourceGuard';
import { ResourceTagsSection } from '../shared/ResourceTagsSection';

import { fileSystemPaths } from './file-systems-paths';
import { useFileSystemAccessPoint, useSetFileSystemAccessPointTags } from './file-systems-queries';
import type { FileSystemAccessPointDetail } from './file-systems-types';
import { DeleteFileSystemAccessPointModal } from './FileSystemModals';
import { FileSystemStatus } from './FileSystemStatus';

function AccessPointSections({ accessPoint }: { accessPoint: FileSystemAccessPointDetail }) {
  const { fileSystemId, posixUser, rootDirectory } = accessPoint;
  const setTags = useSetFileSystemAccessPointTags(fileSystemId, accessPoint.id);
  const creation = rootDirectory?.creation;

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Access point ID', value: accessPoint.id },
            { label: 'Name', value: accessPoint.name ?? EMPTY_VALUE },
            { label: 'Status', value: <FileSystemStatus status={accessPoint.status} /> },
            {
              label: 'File system',
              value: (
                <RouterLink href={fileSystemPaths.detail(fileSystemId)}>{fileSystemId}</RouterLink>
              ),
            },
            {
              label: 'Amazon Resource Name (ARN)',
              value: <CopyableValue label="Access point ARN" value={accessPoint.arn} />,
            },
            { label: 'Owner ID', value: accessPoint.ownerId ?? EMPTY_VALUE },
            { label: 'Client token', value: accessPoint.clientToken ?? EMPTY_VALUE },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">POSIX user</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'User ID', value: posixUser ? String(posixUser.uid) : EMPTY_VALUE },
            { label: 'Group ID', value: posixUser ? String(posixUser.gid) : EMPTY_VALUE },
            {
              label: 'Secondary group IDs',
              value: posixUser?.secondaryGids?.join(', ') || EMPTY_VALUE,
            },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Root directory</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Root directory path', value: rootDirectory?.path ?? '/' },
            {
              label: 'Owner user ID',
              value: creation ? String(creation.ownerUid) : EMPTY_VALUE,
            },
            {
              label: 'Owner group ID',
              value: creation ? String(creation.ownerGid) : EMPTY_VALUE,
            },
            { label: 'Permissions', value: creation?.permissions ?? EMPTY_VALUE },
          ]}
        />
      </Container>
      <ResourceTagsSection resourceType="access point" tags={accessPoint.tags} mutation={setTags} />
    </SpaceBetween>
  );
}

/** Access points can't be changed after they are created, apart from their tags. */
export function FileSystemAccessPointPage() {
  const { fileSystem: fileSystemId = '', accessPoint: id = '' } = useParams();
  const navigate = useNavigate();
  const query = useFileSystemAccessPoint(fileSystemId, id);
  const [isDeleting, setIsDeleting] = useState(false);
  const tabPath = fileSystemPaths.tab(fileSystemId, 'access-points');

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            isNotFound(query.error) ? undefined : (
              <Button disabled={!query.data} onClick={() => setIsDeleting(true)}>
                Delete
              </Button>
            )
          }
        >
          {id}
        </Header>
      }
    >
      <ResourceGuard
        resourceType="access point"
        resourceName={id}
        query={query}
        listPath={tabPath}
        listText="View access points"
      >
        {(accessPoint) => <AccessPointSections accessPoint={accessPoint} />}
      </ResourceGuard>
      {isDeleting && (
        <DeleteFileSystemAccessPointModal
          fileSystemId={fileSystemId}
          id={id}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(tabPath)}
        />
      )}
    </ContentLayout>
  );
}
