import { useCluster } from '../clusters/clusters-queries';
import { isInsightsOn } from '../clusters/clusters-format';
import { EcsMetricsContainer } from './EcsMetricsContainer';
import { SERVICE_INSIGHTS_WIDGETS, SERVICE_WIDGETS } from './metric-widgets';

/** The service page's Health and metrics tab, built without a capture. */
export function HealthAndMetricsTab({
  cluster,
  serviceName,
}: {
  cluster: string;
  serviceName: string;
}) {
  const { data } = useCluster(cluster);
  const hasInsights = isInsightsOn(data?.containerInsights ?? null);
  return (
    <EcsMetricsContainer
      title="Metrics"
      description={
        hasInsights
          ? 'Amazon ECS and Container Insights send metrics for this service to Amazon CloudWatch.'
          : "Turn on Container Insights in the cluster's settings to see task counts, network and storage too."
      }
      resource={{ cluster, serviceName }}
      widgets={hasInsights ? [...SERVICE_WIDGETS, ...SERVICE_INSIGHTS_WIDGETS] : SERVICE_WIDGETS}
    />
  );
}
