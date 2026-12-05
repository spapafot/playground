import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ec2Paths } from '../ec2-paths';
import { useTargetGroupActions } from './TargetGroupModals';
import { TargetGroupDetails, TargetGroupTabs } from './TargetGroupTabs';
import { useTargetGroup } from './target-groups-queries';

export function TargetGroupDetailPage() {
  const { targetGroupName = '' } = useParams();
  const navigate = useNavigate();
  const targetGroup = useTargetGroup(targetGroupName);
  const actions = useTargetGroupActions(targetGroup.data, {
    ariaLabel: 'Actions',
    onDeleted: () => navigate(ec2Paths.targetGroups),
  });

  if (isNotFound(targetGroup.error)) {
    return (
      <NotFoundState
        title="Target group not found"
        message={`The target group ${targetGroupName} does not exist.`}
        backHref={ec2Paths.targetGroups}
        backText="Go to Target groups"
      />
    );
  }

  return (
    <>
      <SpaceBetween size="l">
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh target group"
                onClick={() => void targetGroup.refetch()}
              />
              {actions.actionsMenu}
            </SpaceBetween>
          }
        >
          {targetGroupName}
        </Header>
        {targetGroup.error && (
          <ResourceErrorAlert
            error={targetGroup.error}
            resourceLabel="the target group"
            onRetry={() => void targetGroup.refetch()}
          />
        )}
        <Container header={<Header variant="h2">Details</Header>}>
          {targetGroup.isPending && <LoadingState text="Loading target group" />}
          {targetGroup.data && <TargetGroupDetails targetGroup={targetGroup.data} />}
        </Container>
        {targetGroup.data && <TargetGroupTabs targetGroup={targetGroup.data} />}
      </SpaceBetween>
      {actions.modal}
    </>
  );
}
