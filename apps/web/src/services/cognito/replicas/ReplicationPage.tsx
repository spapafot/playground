import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_REGION } from '../../../config';
import { regionName as nameOfRegion } from '../../secretsmanager/replica-regions';
import type { UserPoolDetail } from '../cognito-types';
import { PoolContent } from '../pools/PoolContent';
import { useReplicas } from './replicas-queries';
import type { UserPoolReplica } from './replicas-types';
import { ReplicasTable } from './ReplicasTable';
import { ReplicationSteps } from './ReplicationSteps';

const PRICING_URL = 'https://aws.amazon.com/cognito/pricing/';

function Introduction() {
  return (
    <Container header={<Header variant="h2">Introducing multi-Region replication</Header>}>
      <SpaceBetween size="m">
        <Box variant="p">
          Multi-Region replication adds business continuity features to your user pool. Users can
          sign in to your applications in additional AWS Regions. Address service interruptions with
          failover to a replica user pool. Set up multi-Region replication in the Region where you
          want your user pool to be the primary replica. In other Regions, the secondary replica
          inherits several configuration options, and the user directory offers read-only
          authentication operations.
        </Box>
        <div>
          <Box fontWeight="bold">Pricing</Box>
          Multi-Region replication adds a cost per monthly active user (MAU) to your bill.{' '}
          <Link external href={PRICING_URL}>
            Learn more
          </Link>
        </div>
      </SpaceBetween>
    </Container>
  );
}

/** A pool can also be the replica of a pool in another Region; only that one adds replicas. */
function findPrimaryElsewhere(replicas: UserPoolReplica[]): UserPoolReplica | undefined {
  return replicas.find(
    ({ role, regionName }) => role === 'PRIMARY' && regionName !== DEFAULT_REGION,
  );
}

function Replication({ pool }: { pool: UserPoolDetail }) {
  const { data: replicas, error, isFetching, refetch } = useReplicas(pool.id);
  if (!replicas) {
    return error ? (
      <ResourceErrorAlert error={error} resourceLabel="replicas" onRetry={() => void refetch()} />
    ) : (
      <LoadingState text="Loading replicas" />
    );
  }
  const primary = findPrimaryElsewhere(replicas);
  return (
    <SpaceBetween size="l">
      {primary ? (
        <Alert type="info">
          This user pool is a secondary replica. Create replicas in the Region of its primary user
          pool, {nameOfRegion(primary.regionName)}.
        </Alert>
      ) : (
        <ReplicationSteps pool={pool} replicas={replicas} />
      )}
      {replicas.length > 1 && (
        <ReplicasTable
          poolId={pool.id}
          replicas={replicas}
          isRefreshing={isFetching}
          onRefresh={() => void refetch()}
        />
      )}
    </SpaceBetween>
  );
}

export function ReplicationPage() {
  const { poolId = '' } = useParams();
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Multi-Region replication" />}>
          Multi-Region replication
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Introduction />
        <PoolContent poolId={poolId}>{(pool) => <Replication pool={pool} />}</PoolContent>
      </SpaceBetween>
    </ContentLayout>
  );
}
