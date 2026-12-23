import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import { useNavigate } from 'react-router-dom';

import { isInsightsOn } from '../clusters/clusters-format';
import type { ClusterDetail } from '../clusters/clusters-types';
import { ecsPaths } from '../ecs-paths';
import { EcsMetricsContainer } from './EcsMetricsContainer';
import { CLUSTER_WIDGETS } from './metric-widgets';

/** The cluster page's Metrics tab, built without a capture. */
export function ClusterMetricsTab({ cluster }: { cluster: ClusterDetail }) {
  const navigate = useNavigate();
  if (!isInsightsOn(cluster.containerInsights)) {
    return (
      <Alert
        type="info"
        header="Container Insights is turned off"
        action={
          <Button onClick={() => navigate(ecsPaths.updateCluster(cluster.clusterName))}>
            Update cluster
          </Button>
        }
      >
        Turn it on under Monitoring to see the CPU, memory, network and storage use of this cluster,
        and its number of tasks and services.
      </Alert>
    );
  }
  return (
    <EcsMetricsContainer
      title="Metrics"
      description="Container Insights sends the metrics of this cluster to Amazon CloudWatch."
      resource={{ cluster: cluster.clusterName }}
      widgets={CLUSTER_WIDGETS}
    />
  );
}
