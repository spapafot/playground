import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo, useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { onlyConnectedTo } from '../../../components/resource-map/resource-map-graph';
import { ResourceMapGraph } from '../../../components/resource-map/ResourceMapGraph';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { buildLoadBalancerMap, unhealthyTargetIds } from './load-balancer-resource-map';
import type { Elbv2LoadBalancerType, LoadBalancerSummary } from './load-balancer-types';
import { useLoadBalancerResourceMap } from './load-balancers-queries';

type MapView = 'overview' | 'unhealthy';

/** How the listeners, rules, target groups and targets of a load balancer hang together. */
export function ResourceMapTab({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const resourceMap = useLoadBalancerResourceMap(loadBalancer.name);
  const [view, setView] = useState<MapView>('overview');
  const unhealthyIds = useMemo(
    () => (resourceMap.data ? unhealthyTargetIds(resourceMap.data) : []),
    [resourceMap.data],
  );
  const model = useMemo(() => {
    if (!resourceMap.data) return null;
    const overview = buildLoadBalancerMap(
      loadBalancer.type as Elbv2LoadBalancerType,
      resourceMap.data,
    );
    return view === 'overview' ? overview : onlyConnectedTo(overview, unhealthyIds);
  }, [resourceMap.data, loadBalancer.type, view, unhealthyIds]);

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Choose a resource to see what it is connected to."
          actions={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <SegmentedControl
                label="Resource map view"
                selectedId={view}
                options={[
                  { id: 'overview', text: 'Overview' },
                  { id: 'unhealthy', text: `Unhealthy target map (${unhealthyIds.length})` },
                ]}
                onChange={({ detail }) => setView(detail.selectedId as MapView)}
              />
              <Button
                iconName="refresh"
                ariaLabel="Refresh resource map"
                loading={resourceMap.isFetching && !resourceMap.isPending}
                onClick={() => void resourceMap.refetch()}
              />
            </SpaceBetween>
          }
        >
          Resource map
        </Header>
      }
    >
      {resourceMap.isPending && <LoadingState text="Loading the resource map" />}
      {resourceMap.error && (
        <ResourceErrorAlert
          error={resourceMap.error}
          resourceLabel="the resource map"
          onRetry={() => void resourceMap.refetch()}
        />
      )}
      {model &&
        (view === 'unhealthy' && unhealthyIds.length === 0 ? (
          <EmptyState
            title="No unhealthy targets"
            description="No target of this load balancer fails its health check."
          />
        ) : (
          <ResourceMapGraph model={model} fitsWidth />
        ))}
    </Container>
  );
}
