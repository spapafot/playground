import Alert from '@cloudscape-design/components/alert';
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
import { JsonBlock } from '../../../components/JsonBlock';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { s3Paths } from '../s3-paths';
import { PolicySection } from '../shared/PolicySection';
import { ResourceGuard } from '../shared/ResourceGuard';
import { ResourceTagsSection } from '../shared/ResourceTagsSection';
import { useTabParam } from '../shared/use-tab-param';
import { FILE_SYSTEM_TAB_IDS, fileSystemPaths } from './file-systems-paths';
import {
  useDeleteFileSystemPolicy,
  useFileSystem,
  useSetFileSystemTags,
} from './file-systems-queries';
import type { FileSystemDetail } from './file-systems-types';
import { FileSystemAccessPointsTab } from './FileSystemAccessPointsTab';
import { DeleteFileSystemModal } from './FileSystemModals';
import { FileSystemStatus } from './FileSystemStatus';
import { MountTargetsTab } from './MountTargetsTab';
import { SynchronizationTab } from './SynchronizationTab';

const MOUNT_DIRECTORY = '/mnt/s3files';

function toMountCommands(fileSystemId: string): string {
  return [
    `sudo mkdir -p ${MOUNT_DIRECTORY}`,
    `sudo mount -t s3files ${fileSystemId}:/ ${MOUNT_DIRECTORY}`,
  ].join('\n');
}

function OverviewTab({ fileSystem }: { fileSystem: FileSystemDetail }) {
  return (
    <SpaceBetween size="l">
      {fileSystem.statusMessage && <Alert type="warning">{fileSystem.statusMessage}</Alert>}
      <Container header={<Header variant="h2">File system overview</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Status', value: <FileSystemStatus status={fileSystem.status} /> },
            { label: 'Name', value: fileSystem.name ?? EMPTY_VALUE },
            { label: 'Creation date', value: formatDateTime(fileSystem.creationDate) },
            {
              label: 'Bucket',
              value: (
                <RouterLink href={s3Paths.bucket(fileSystem.bucketName)}>
                  {fileSystem.bucketName}
                </RouterLink>
              ),
            },
            { label: 'Prefix', value: fileSystem.prefix || 'Entire bucket' },
            {
              label: 'Encryption',
              value: fileSystem.kmsKeyId ?? 'Encryption settings of the bucket',
            },
            {
              label: 'Amazon Resource Name (ARN)',
              value: <CopyableValue label="File system ARN" value={fileSystem.arn} />,
            },
            {
              label: 'IAM role',
              value: <CopyableValue label="IAM role ARN" value={fileSystem.roleArn} />,
            },
          ]}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Run these commands on an instance in the VPC of a mount target."
          >
            Attach to an EC2 instance
          </Header>
        }
      >
        <JsonBlock label="Mount commands" text={toMountCommands(fileSystem.id)} showCopyButton />
      </Container>
    </SpaceBetween>
  );
}

function PermissionsTab({ fileSystem }: { fileSystem: FileSystemDetail }) {
  const deletePolicy = useDeleteFileSystemPolicy(fileSystem.id);

  return (
    <PolicySection
      title="File system policy"
      description="The file system policy, written in JSON, controls which clients can mount, read and write the file system."
      policy={fileSystem.policy}
      editPath={fileSystemPaths.editPolicy(fileSystem.id)}
      deleteMutation={deletePolicy}
    />
  );
}

function TagsTab({ fileSystem }: { fileSystem: FileSystemDetail }) {
  const setTags = useSetFileSystemTags(fileSystem.id);
  return (
    <ResourceTagsSection resourceType="file system" tags={fileSystem.tags} mutation={setTags} />
  );
}

function FileSystemTabs({ fileSystem }: { fileSystem: FileSystemDetail }) {
  const { activeTabId, openTab } = useTabParam(FILE_SYSTEM_TAB_IDS);

  return (
    <Tabs
      ariaLabel="File system sections"
      activeTabId={activeTabId}
      onChange={({ detail }) => openTab(detail.activeTabId)}
      tabs={[
        { id: 'overview', label: 'Overview', content: <OverviewTab fileSystem={fileSystem} /> },
        {
          id: 'access-points',
          label: 'Access points',
          content: <FileSystemAccessPointsTab fileSystemId={fileSystem.id} />,
        },
        {
          id: 'mount-targets',
          label: 'Mount targets',
          content: <MountTargetsTab fileSystemId={fileSystem.id} />,
        },
        {
          id: 'synchronization',
          label: 'Synchronization',
          content: <SynchronizationTab fileSystem={fileSystem} />,
        },
        {
          id: 'permissions',
          label: 'Permissions',
          content: <PermissionsTab fileSystem={fileSystem} />,
        },
        { id: 'tags', label: 'Tags', content: <TagsTab fileSystem={fileSystem} /> },
      ]}
    />
  );
}

export function FileSystemPage() {
  const { fileSystem: id = '' } = useParams();
  const navigate = useNavigate();
  const query = useFileSystem(id);
  const [isDeleting, setIsDeleting] = useState(false);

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
        resourceType="file system"
        resourceName={id}
        query={query}
        listPath={fileSystemPaths.list}
        listText="View all file systems"
      >
        {(fileSystem) => <FileSystemTabs fileSystem={fileSystem} />}
      </ResourceGuard>
      {isDeleting && (
        <DeleteFileSystemModal
          id={id}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(fileSystemPaths.list)}
        />
      )}
    </ContentLayout>
  );
}
