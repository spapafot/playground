import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatElapsedTime } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { useInstanceActions } from './actions/use-instance-actions';
import { instanceLabel } from './instance-rules';
import { useInstance } from './instances-queries';
import { InstanceSummaryPairs } from './tabs/InstanceSummaryPairs';
import { InstanceTabs } from './tabs/InstanceTabs';
import { useNow } from './use-now';

export function InstanceDetailPage() {
  const { instanceId = '' } = useParams();
  const instance = useInstance(instanceId);
  const actions = useInstanceActions(instance.data ? [instance.data] : []);
  const now = useNow();

  if (isNotFound(instance.error)) {
    return (
      <NotFoundState
        title="Instance not found"
        message={`The instance ${instanceId} does not exist.`}
        backHref={ec2Paths.instances}
        backText="Go to Instances"
      />
    );
  }

  const label = instance.data ? instanceLabel(instance.data) : instanceId;
  const updatedAt = instance.dataUpdatedAt;
  return (
    <>
      <SpaceBetween size="l">
        {instance.error && (
          <ResourceErrorAlert
            error={instance.error}
            resourceLabel="the instance"
            onRetry={() => void instance.refetch()}
          />
        )}
        {/* As captured, the page title heads the summary container */}
        <Container
          header={
            <Header
              variant="h1"
              info={<InfoLink topic="Instance overview" />}
              description={
                updatedAt
                  ? `Updated ${formatElapsedTime(updatedAt, Math.max(now, updatedAt))} ago`
                  : undefined
              }
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh instance details"
                    onClick={() => void instance.refetch()}
                  />
                  {actions.stateMenu}
                  {actions.actionsMenu}
                </SpaceBetween>
              }
            >
              {`Instance summary for ${label}`}
            </Header>
          }
        >
          {instance.isPending && <LoadingState text="Loading instance" />}
          {instance.data && <InstanceSummaryPairs instance={instance.data} />}
        </Container>
        {instance.data && <InstanceTabs instance={instance.data} />}
      </SpaceBetween>
      {actions.modal}
    </>
  );
}
