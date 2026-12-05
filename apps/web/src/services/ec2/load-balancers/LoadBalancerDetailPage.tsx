import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { CLASSIC_LOAD_BALANCER_TYPE, ec2Paths, LOAD_BALANCER_SEARCH_PARAMS } from '../ec2-paths';
import { ClassicLoadBalancerTabs } from './ClassicTabs';
import { useClassicLoadBalancer, useLoadBalancer } from './load-balancers-queries';
import { LoadBalancerDetails } from './LoadBalancerDetails';
import { LoadBalancerTabs } from './LoadBalancerTabs';
import { useLoadBalancerActions } from './use-load-balancer-actions';

export function LoadBalancerDetailPage() {
  const { loadBalancerName = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isClassic =
    searchParams.get(LOAD_BALANCER_SEARCH_PARAMS.type) === CLASSIC_LOAD_BALANCER_TYPE;
  const elbv2 = useLoadBalancer(loadBalancerName, !isClassic);
  const classic = useClassicLoadBalancer(loadBalancerName, isClassic);
  const query = isClassic ? classic : elbv2;
  const actions = useLoadBalancerActions(query.data, {
    ariaLabel: 'Actions',
    onDeleted: () => navigate(ec2Paths.loadBalancers),
  });

  if (isNotFound(query.error)) {
    return (
      <NotFoundState
        title="Load balancer not found"
        message={`The load balancer ${loadBalancerName} does not exist.`}
        backHref={ec2Paths.loadBalancers}
        backText="Go to Load balancers"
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
                ariaLabel="Refresh load balancer"
                onClick={() => void query.refetch()}
              />
              {actions.actionsMenu}
            </SpaceBetween>
          }
        >
          {loadBalancerName}
        </Header>
        {query.error && (
          <ResourceErrorAlert
            error={query.error}
            resourceLabel="the load balancer"
            onRetry={() => void query.refetch()}
          />
        )}
        <Container header={<Header variant="h2">Details</Header>}>
          {query.isPending && <LoadingState text="Loading load balancer" />}
          {query.data && <LoadBalancerDetails loadBalancer={query.data} />}
        </Container>
        {classic.data && isClassic && <ClassicLoadBalancerTabs loadBalancer={classic.data} />}
        {elbv2.data && !isClassic && <LoadBalancerTabs loadBalancer={elbv2.data} />}
      </SpaceBetween>
      {actions.modal}
    </>
  );
}
