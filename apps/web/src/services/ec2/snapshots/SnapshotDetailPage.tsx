import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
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
import { ManageTagsModal } from '../components/ManageTagsModal';
import { ec2Paths } from '../ec2-paths';
import { resourceTitle } from '../volumes/volume-format';
import { SnapshotActions } from './SnapshotActions';
import { SnapshotDetails } from './SnapshotDetails';
import { SnapshotSettingsTab, StorageTierDetails } from './SnapshotSettingsTabs';
import { useSnapshot } from './snapshots-queries';

// Amazon's AMI snapshots are listed under Public snapshots and cannot be changed
const AMAZON_OWNER_ALIAS = 'amazon';

export function SnapshotDetailPage() {
  const { snapshotId = '' } = useParams();
  const navigate = useNavigate();
  const snapshot = useSnapshot(snapshotId);
  const [isManagingTags, setIsManagingTags] = useState(false);

  if (snapshot.isPending) return <LoadingState text="Loading snapshot" />;
  if (snapshot.error) {
    return isNotFound(snapshot.error) ? (
      <NotFoundState
        title="Snapshot not found"
        message={`The snapshot ${snapshotId} does not exist.`}
        backHref={ec2Paths.snapshots}
        backText="Go to Snapshots"
      />
    ) : (
      <ResourceErrorAlert
        error={snapshot.error}
        resourceLabel="snapshot"
        onRetry={() => void snapshot.refetch()}
      />
    );
  }

  const data = snapshot.data;
  const owned = data.ownerAlias !== AMAZON_OWNER_ALIAS;

  const tagsTable = (
    <TagsTable
      tags={Object.fromEntries(data.tags.map((tag) => [tag.key, tag.value]))}
      emptyDescription="There are no tags associated with this snapshot."
      actions={
        owned ? <Button onClick={() => setIsManagingTags(true)}>Manage tags</Button> : undefined
      }
    />
  );

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Snapshot details" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh snapshot details"
                onClick={() => void snapshot.refetch()}
              />
              <SnapshotActions
                snapshots={[data]}
                owned={owned}
                onDeleted={() => navigate(ec2Paths.snapshots)}
              />
            </SpaceBetween>
          }
        >
          {resourceTitle(data.snapshotId, data.name)}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Details</Header>}>
          <SnapshotDetails snapshot={data} />
        </Container>
        {owned ? (
          <Tabs
            ariaLabel="Snapshot"
            tabs={[
              {
                id: 'settings',
                label: 'Snapshot settings',
                content: <SnapshotSettingsTab snapshot={data} />,
              },
              {
                id: 'storage-tier',
                label: 'Storage tier',
                content: (
                  <Container header={<Header variant="h2">Storage tier</Header>}>
                    <StorageTierDetails snapshot={data} />
                  </Container>
                ),
              },
              { id: 'tags', label: 'Tags', content: tagsTable },
            ]}
          />
        ) : (
          tagsTable
        )}
      </SpaceBetween>
      {isManagingTags && (
        <ManageTagsModal
          resourceId={data.snapshotId}
          tags={data.tags}
          invalidates={['snapshots']}
          onDismiss={() => setIsManagingTags(false)}
        />
      )}
    </ContentLayout>
  );
}
