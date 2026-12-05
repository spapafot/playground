import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { DEFAULT_REGION, EMPTY_VALUE } from '../../../../config';
import { RdsStatusIndicator } from '../../components/RdsStatusIndicator';
import { formatEngine } from '../../rds-format';
import type { DbCluster, DbInstance } from '../../rds-types';
import {
  formatClusterSize,
  formatRecommendationSummary,
  instanceRole,
  ROLES,
} from '../databases-format';
import { useRecommendations } from '../databases-queries';

const SUMMARY_COLUMNS = 4;

interface InstanceSummaryProps {
  instance: DbInstance;
  cluster: DbCluster | null;
}

/** The console's "Summary" without "CPU" and "Current activity" (no metrics). */
export function InstanceSummary({ instance, cluster }: InstanceSummaryProps) {
  const { data: recommendations } = useRecommendations('instance', instance.id);

  return (
    <Container header={<Header variant="h2">Summary</Header>}>
      <KeyValuePairs
        columns={SUMMARY_COLUMNS}
        items={[
          { label: 'DB identifier', value: instance.id },
          { label: 'Status', value: <RdsStatusIndicator status={instance.status} /> },
          { label: 'Role', value: instanceRole(instance, cluster) },
          { label: 'Engine', value: formatEngine(instance.engine) },
          { label: 'Recommendations', value: formatRecommendationSummary(recommendations) },
          { label: 'Class', value: instance.instanceClass || EMPTY_VALUE },
          { label: 'Region & AZ', value: instance.availabilityZone ?? EMPTY_VALUE },
        ]}
      />
    </Container>
  );
}

export function ClusterSummary({ cluster }: { cluster: DbCluster }) {
  const { data: recommendations } = useRecommendations('cluster', cluster.id);

  return (
    <Container header={<Header variant="h2">Summary</Header>}>
      <KeyValuePairs
        columns={SUMMARY_COLUMNS}
        items={[
          { label: 'DB identifier', value: cluster.id },
          { label: 'Status', value: <RdsStatusIndicator status={cluster.status} /> },
          { label: 'Role', value: ROLES.regionalCluster },
          { label: 'Engine', value: formatEngine(cluster.engine) },
          { label: 'Recommendations', value: formatRecommendationSummary(recommendations) },
          { label: 'Size', value: formatClusterSize(cluster) },
          { label: 'Region & AZ', value: DEFAULT_REGION },
        ]}
      />
    </Container>
  );
}
