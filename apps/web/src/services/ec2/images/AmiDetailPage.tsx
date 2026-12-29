import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsTable } from '../../../components/TagsTable';
import { ManageTagsModal } from '../components/ManageTagsModal';
import { formatGiB, formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { yesNo } from '../volumes/volume-format';
import { AmiActions } from './AmiActions';
import { AmiDetails } from './AmiDetails';
import { isDisabledImage, isOwnImage, LAUNCH_DISABLED_REASON } from './ami-rules';
import { isImagePending, useImage } from './images-queries';

function optionalYesNo(value: boolean | null): string {
  return value === null ? MISSING_VALUE : yesNo(value);
}

export function AmiDetailPage() {
  const { imageId = '' } = useParams();
  const navigate = useNavigate();
  const image = useImage(imageId);
  const [isManagingTags, setIsManagingTags] = useState(false);

  if (image.isPending) return <LoadingState text="Loading AMI" />;
  if (image.error) {
    return isNotFound(image.error) ? (
      <NotFoundState
        title="AMI not found"
        message={`The AMI ${imageId} does not exist.`}
        backHref={ec2Paths.amis}
        backText="Go to AMIs"
      />
    ) : (
      <ResourceErrorAlert
        error={image.error}
        resourceLabel="AMI"
        onRetry={() => void image.refetch()}
      />
    );
  }

  const data = image.data;
  const isOwned = isOwnImage(data);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="AMI details" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh AMI details"
                onClick={() => void image.refetch()}
              />
              <AmiActions image={data} onDeregistered={() => navigate(ec2Paths.amis)} />
              <Button
                variant="primary"
                disabled={isImagePending(data) || isDisabledImage(data)}
                disabledReason={isDisabledImage(data) ? LAUNCH_DISABLED_REASON : undefined}
                onClick={() => navigate(ec2Paths.launchInstance({ imageId: data.imageId }))}
              >
                Launch instance from AMI
              </Button>
            </SpaceBetween>
          }
        >
          {data.imageId}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Details</Header>}>
          <AmiDetails image={data} />
        </Container>
        <Table
          items={data.blockDevices}
          trackBy="deviceName"
          header={<Header counter={`(${data.blockDevices.length})`}>Block devices</Header>}
          empty={
            <EmptyState title="No block devices" description="This AMI has no block devices." />
          }
          columnDefinitions={[
            {
              id: 'deviceName',
              header: 'Device name',
              cell: (device) => formatValue(device.deviceName),
              isRowHeader: true,
            },
            {
              id: 'snapshotId',
              header: 'Snapshot ID',
              cell: (device) => formatValue(device.snapshotId ?? device.virtualName),
            },
            { id: 'size', header: 'Size', cell: (device) => formatGiB(device.volumeSizeGiB) },
            {
              id: 'volumeType',
              header: 'Volume type',
              cell: (device) => formatValue(device.volumeType),
            },
            {
              id: 'deleteOnTermination',
              header: 'Delete on termination',
              cell: (device) => optionalYesNo(device.deleteOnTermination),
            },
            {
              id: 'encrypted',
              header: 'Encrypted',
              cell: (device) => optionalYesNo(device.encrypted),
            },
          ]}
        />
        <TagsTable
          tags={Object.fromEntries(data.tags.map((tag) => [tag.key, tag.value]))}
          emptyDescription="There are no tags associated with this AMI."
          actions={
            isOwned ? (
              <Button onClick={() => setIsManagingTags(true)}>Manage tags</Button>
            ) : undefined
          }
        />
      </SpaceBetween>
      {isManagingTags && (
        <ManageTagsModal
          resourceId={data.imageId}
          tags={data.tags}
          invalidates={['images']}
          onDismiss={() => setIsManagingTags(false)}
        />
      )}
    </ContentLayout>
  );
}
