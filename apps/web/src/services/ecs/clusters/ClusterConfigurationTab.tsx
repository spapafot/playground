import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { s3Paths } from '../../s3/s3-paths';
import { formatContainerInsights, formatDefaultStrategy } from './clusters-format';
import type { ClusterDetail, ExecuteCommandLogging } from './clusters-types';

const AWS_OWNED_KEY = 'AWS owned key';
const LOGGING_LABELS: Record<ExecuteCommandLogging, string> = {
  DEFAULT: 'Default',
  OVERRIDE: 'Override',
  NONE: 'None',
};

function ExecuteCommandContainer({ cluster }: { cluster: ClusterDetail }) {
  const { executeCommand } = cluster;
  const logGroupName = executeCommand?.cloudWatchLogGroupName;
  const bucketName = executeCommand?.s3BucketName;
  return (
    <Container header={<Header variant="h2">ECS Exec</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          // ECS logs as the task definition says until the cluster has a setting of its own
          { label: 'Logging', value: LOGGING_LABELS[executeCommand?.logging ?? 'DEFAULT'] },
          { label: 'KMS key', value: executeCommand?.kmsKeyId ?? EMPTY_VALUE },
          {
            label: 'CloudWatch log group',
            value: logGroupName ? (
              <RouterLink href={cloudwatchPaths.logGroup(logGroupName)}>{logGroupName}</RouterLink>
            ) : (
              EMPTY_VALUE
            ),
          },
          {
            label: 'S3 bucket',
            value: bucketName ? (
              <RouterLink href={s3Paths.bucket(bucketName)}>{bucketName}</RouterLink>
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'S3 key prefix', value: executeCommand?.s3KeyPrefix ?? EMPTY_VALUE },
        ]}
      />
    </Container>
  );
}

/** The cluster's settings as they were saved, built without a capture. */
export function ClusterConfigurationTab({ cluster }: { cluster: ClusterDetail }) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Cluster configuration</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            {
              label: 'CloudWatch monitoring',
              value: formatContainerInsights(cluster.containerInsights),
            },
            {
              label: 'Default capacity provider strategy',
              value: formatDefaultStrategy(cluster.defaultCapacityProviderStrategy),
            },
            {
              label: 'Default Service Connect namespace',
              value: cluster.defaultNamespace ?? EMPTY_VALUE,
            },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Encryption</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Managed storage', value: cluster.managedStorage?.kmsKeyId ?? AWS_OWNED_KEY },
            {
              label: 'Fargate ephemeral storage',
              value: cluster.managedStorage?.fargateEphemeralStorageKmsKeyId ?? AWS_OWNED_KEY,
            },
          ]}
        />
      </Container>
      <ExecuteCommandContainer cluster={cluster} />
    </SpaceBetween>
  );
}
