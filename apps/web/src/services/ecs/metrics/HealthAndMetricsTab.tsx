import SpaceBetween from '@cloudscape-design/components/space-between';

import { useCluster } from '../clusters/clusters-queries';
import { isInsightsOn } from '../clusters/clusters-format';
import type { ServiceDetail } from '../clusters/clusters-types';
import { LoadBalancerHealth } from '../load-balancing/LoadBalancerHealth';
import { EcsMetricsContainer } from './EcsMetricsContainer';
import { SERVICE_INSIGHTS_WIDGETS, SERVICE_WIDGETS } from './metric-widgets';

/** The service page's Health and metrics tab, built without a capture. */
export function HealthAndMetricsTab({
  cluster,
  service,
}: {
  cluster: string;
  service: ServiceDetail;
}) {
  const { data } = useCluster(cluster);
  const hasInsights = isInsightsOn(data?.containerInsights ?? null);
  return (
    <SpaceBetween size="l">
      <LoadBalancerHealth service={service} />
      <EcsMetricsContainer
        title="Metrics"
        description={
          hasInsights
            ? 'Amazon ECS and Container Insights send metrics for this service to Amazon CloudWatch.'
            : "Turn on Container Insights in the cluster's settings to see task counts, network and storage too."
        }
        resource={{ cluster, serviceName: service.serviceName }}
        widgets={hasInsights ? [...SERVICE_WIDGETS, ...SERVICE_INSIGHTS_WIDGETS] : SERVICE_WIDGETS}
      />
    </SpaceBetween>
  );
}
