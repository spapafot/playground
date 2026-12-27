import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { DeleteResourceTab } from '../../components/DeleteResourceTab';
import { ResourceStateIndicator } from '../../components/ResourceStateIndicator';
import { ResourceTagsTab } from '../../components/ResourceTagsTab';
import { formatLocation } from '../../lightsail-format';
import { lightsailPaths, TAB_SEARCH_PARAM } from '../../lightsail-paths';
import { lightsailQueryKeys, useRegion } from '../../lightsail-queries';
import type { DiskSummary } from '../../lightsail-types';
import { formatDiskSize } from '../storage-format';
import { useDeleteDisk, useDisk } from '../storage-queries';
import { AttachTab } from './AttachTab';
import { DiskSnapshotsTab } from './DiskSnapshotsTab';
import { LightsailNotFound } from '../../components/LightsailNotFound';

const TAB_IDS = ['attach', 'snapshots', 'tags', 'delete'] as const;
type DiskTabId = (typeof TAB_IDS)[number];

function readTab(searchParams: URLSearchParams): DiskTabId {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return TAB_IDS.find((id) => id === tab) ?? 'attach';
}

function AttachmentLine({ disk }: { disk: DiskSummary }) {
  if (!disk.attachedTo) return <Box variant="span">Not attached to an instance</Box>;
  return (
    <Box variant="span">
      Attached to{' '}
      <RouterLink href={lightsailPaths.instance(disk.attachedTo)}>{disk.attachedTo}</RouterLink>
      {disk.path ? ` at ${disk.path}` : ''}
    </Box>
  );
}

/** The disk page (built without a capture), with its tabs in ?tab=. */
export function DiskPage() {
  const { name = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const region = useRegion();
  const deleteDisk = useDeleteDisk();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [isAwaitingDetach, setAwaitingDetach] = useState(false);
  const activeTab = readTab(searchParams);
  // A deleted disk answers 404: stop reading it and keep the page until it navigates away
  const isBeingDeleted = deleteDisk.isPending || deleteDisk.isSuccess;
  const disk = useDisk(name, { isEnabled: !isBeingDeleted, isAwaitingDetach });

  function confirmDelete(): void {
    deleteDisk.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the disk ${name}.` });
        navigate(lightsailPaths.storage);
      },
      onError: (error) => reportError(error, `Failed to delete disk ${name}`),
    });
  }

  if (isNotFound(disk.error) && !isBeingDeleted) {
    return (
      <LightsailNotFound
        title="Disk not found"
        message={`The disk ${name} does not exist in this Region.`}
        backHref={lightsailPaths.storage}
        backText="Go to Storage"
      />
    );
  }

  const data = disk.data;
  // Once the detach has gone through, stop the extra polling
  if (isAwaitingDetach && data && !data.isAttached) setAwaitingDetach(false);

  function renderContent() {
    if (disk.error && !isBeingDeleted) {
      return (
        <ResourceErrorAlert
          error={disk.error}
          resourceLabel="disk"
          onRetry={() => void disk.refetch()}
        />
      );
    }
    if (!data) return <LoadingState text="Loading disk" />;
    return (
      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) =>
          navigate(lightsailPaths.disk(name, detail.activeTabId), { replace: true })
        }
        tabs={[
          {
            id: 'attach',
            label: 'Attach',
            content: <AttachTab disk={data} onDetached={() => setAwaitingDetach(true)} />,
          },
          { id: 'snapshots', label: 'Snapshots', content: <DiskSnapshotsTab disk={data} /> },
          {
            id: 'tags',
            label: 'Tags',
            content: (
              <ResourceTagsTab
                resourceName={name}
                tags={data.tags}
                invalidates={[lightsailQueryKeys.disks]}
              />
            ),
          },
          {
            id: 'delete',
            label: 'Delete',
            content: (
              <SpaceBetween size="l">
                {data.attachedTo && (
                  <Alert type="info">
                    The disk is attached to {data.attachedTo}. Stop the instance and detach the disk
                    on the Attach tab before you delete it.
                  </Alert>
                )}
                <DeleteResourceTab
                  resourceType="disk"
                  resourceName={name}
                  description="Deleting the disk removes it, its data and its automatic snapshots for good. Its manual snapshots are kept, so you can create a new disk from them."
                  isDeleting={deleteDisk.isPending}
                  onDelete={confirmDelete}
                />
              </SpaceBetween>
            ),
          },
        ]}
      />
    );
  }

  return (
    <ContentLayout
      header={
        <SpaceBetween size="xs">
          <Header
            variant="h1"
            description={
              data
                ? [
                    formatDiskSize(data.sizeInGb),
                    formatLocation(
                      data.location,
                      region.data?.displayName ?? data.location.regionName,
                    ),
                  ].join(' · ')
                : undefined
            }
          >
            {name}
          </Header>
          {data && (
            <SpaceBetween direction="horizontal" size="m">
              <ResourceStateIndicator state={data.state} />
              <AttachmentLine disk={data} />
            </SpaceBetween>
          )}
        </SpaceBetween>
      }
    >
      {renderContent()}
    </ContentLayout>
  );
}
