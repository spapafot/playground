import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import ProgressBar from '@cloudscape-design/components/progress-bar';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsTable } from '../../../components/TagsTable';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { ManageTagsModal } from '../components/ManageTagsModal';
import { formatDetailDate, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { resourceTitle } from './volume-format';
import { VolumeActions } from './VolumeActions';
import { VolumeDetails, VolumeStatusChecks } from './VolumeDetails';
import { useVolume, useVolumeModifications } from './volumes-queries';
import type { VolumeModificationSummary } from './volumes-types';

const MODIFICATION_COLUMNS = 3;

/** "gp3, 20 GiB, 3000 IOPS, 125 MiB/s" for one side of a modification. */
function volumeShape(
  volumeType: string | null,
  sizeGiB: number | null,
  iops: number | null,
  throughput: number | null,
): string {
  const parts = [
    volumeType,
    sizeGiB === null ? null : `${sizeGiB} GiB`,
    iops === null ? null : `${iops} IOPS`,
    throughput === null ? null : `${throughput} MiB/s`,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(', ') : MISSING_VALUE;
}

function ModificationContainer({ modification }: { modification: VolumeModificationSummary }) {
  return (
    <Container header={<Header variant="h2">Volume modification</Header>}>
      <KeyValuePairs
        columns={MODIFICATION_COLUMNS}
        items={[
          {
            label: 'Modification state',
            value: <Ec2StateIndicator state={modification.state} />,
          },
          {
            label: 'Progress',
            value: (
              <ProgressBar
                value={modification.progress ?? 0}
                ariaLabel="Modification progress"
                additionalInfo={modification.statusMessage ?? undefined}
              />
            ),
          },
          { label: 'Start time', value: formatDetailDate(modification.startTime) },
          {
            label: 'Original',
            value: volumeShape(
              modification.originalVolumeType,
              modification.originalSizeGiB,
              modification.originalIops,
              modification.originalThroughput,
            ),
          },
          {
            label: 'Target',
            value: volumeShape(
              modification.targetVolumeType,
              modification.targetSizeGiB,
              modification.targetIops,
              modification.targetThroughput,
            ),
          },
          { label: 'End time', value: formatDetailDate(modification.endTime) },
        ]}
      />
    </Container>
  );
}

export function VolumeDetailPage() {
  const { volumeId = '' } = useParams();
  const navigate = useNavigate();
  const volume = useVolume(volumeId);
  const modifications = useVolumeModifications(volumeId);
  const [isManagingTags, setIsManagingTags] = useState(false);

  if (volume.isPending) return <LoadingState text="Loading volume" />;
  if (volume.error) {
    return isNotFound(volume.error) ? (
      <NotFoundState
        title="Volume not found"
        message={`The volume ${volumeId} does not exist.`}
        backHref={ec2Paths.volumes}
        backText="Go to Volumes"
      />
    ) : (
      <ResourceErrorAlert
        error={volume.error}
        resourceLabel="volume"
        onRetry={() => void volume.refetch()}
      />
    );
  }

  const data = volume.data;
  // The emulator lists one modification per volume, the latest
  const latestModification = modifications.data?.[0];

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Volume details" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh volume details"
                onClick={() => {
                  void volume.refetch();
                  void modifications.refetch();
                }}
              />
              <VolumeActions volumes={[data]} onDeleted={() => navigate(ec2Paths.volumes)} />
            </SpaceBetween>
          }
        >
          {resourceTitle(data.volumeId, data.name)}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Details</Header>}>
          <VolumeDetails volume={data} />
        </Container>
        {latestModification && <ModificationContainer modification={latestModification} />}
        <Tabs
          tabs={[
            {
              id: 'status-checks',
              label: 'Status checks',
              content: (
                <Container header={<Header variant="h2">Status checks</Header>}>
                  <VolumeStatusChecks volume={data} />
                </Container>
              ),
            },
            {
              id: 'tags',
              label: 'Tags',
              content: (
                <TagsTable
                  tags={Object.fromEntries(data.tags.map((tag) => [tag.key, tag.value]))}
                  emptyDescription="There are no tags associated with this volume."
                  actions={<Button onClick={() => setIsManagingTags(true)}>Manage tags</Button>}
                />
              ),
            },
          ]}
        />
      </SpaceBetween>
      {isManagingTags && (
        <ManageTagsModal
          resourceId={data.volumeId}
          tags={data.tags}
          invalidates={['volumes']}
          onDismiss={() => setIsManagingTags(false)}
        />
      )}
    </ContentLayout>
  );
}
