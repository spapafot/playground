import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ec2Paths } from '../ec2-paths';
import { DeleteAutoScalingGroupModal } from './AutoScalingGroupModals';
import { AutoScalingGroupTabs } from './AutoScalingGroupTabs';
import { useAutoScalingGroup } from './auto-scaling-groups-queries';

export function AutoScalingGroupDetailPage() {
  const { autoScalingGroupName = '' } = useParams();
  const navigate = useNavigate();
  const group = useAutoScalingGroup(autoScalingGroupName);
  const [isDeleting, setIsDeleting] = useState(false);

  if (group.isPending) return <LoadingState text="Loading Auto Scaling group" />;
  if (group.error) {
    return isNotFound(group.error) ? (
      <NotFoundState
        title="Auto Scaling group not found"
        message={`The Auto Scaling group ${autoScalingGroupName} does not exist.`}
        backHref={ec2Paths.autoScalingGroups}
        backText="Go to Auto Scaling groups"
      />
    ) : (
      <ResourceErrorAlert
        error={group.error}
        resourceLabel="Auto Scaling group"
        onRetry={() => void group.refetch()}
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Auto Scaling group details" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh Auto Scaling group"
                onClick={() => void group.refetch()}
              />
              <Button onClick={() => setIsDeleting(true)}>Delete</Button>
            </SpaceBetween>
          }
        >
          {group.data.name}
        </Header>
      }
    >
      <AutoScalingGroupTabs group={group.data} />
      {isDeleting && (
        <DeleteAutoScalingGroupModal
          group={group.data}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(ec2Paths.autoScalingGroups)}
        />
      )}
    </ContentLayout>
  );
}
