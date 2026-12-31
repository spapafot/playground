import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Table from '@cloudscape-design/components/table';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { orEmpty } from '../../cloudfront/cloudfront-format';
import { cloudFrontPaths } from '../../cloudfront/cloudfront-paths';
import { useDistributions } from '../../cloudfront/cloudfront-queries';
import { distributionsOf } from './load-balancer-distribution';
import type { LoadBalancerSummary } from './load-balancer-types';

/** The distributions of CloudFront in front of the load balancer. */
export function CloudFrontIntegration({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const followLink = useFollowLink();
  const { data, error, isPending, refetch } = useDistributions();
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="the distributions"
        onRetry={() => void refetch()}
      />
    );
  }
  return (
    <Table
      items={distributionsOf(data ?? [], loadBalancer)}
      trackBy="id"
      loading={isPending}
      loadingText="Loading distributions"
      ariaLabels={{ tableLabel: 'Amazon CloudFront' }}
      header={
        <Header
          variant="h2"
          description="Apply application layer acceleration in front of the load balancer."
          actions={
            <Button href={cloudFrontPaths.createDistribution} onFollow={followLink}>
              Create distribution
            </Button>
          }
        >
          Amazon CloudFront
        </Header>
      }
      empty={
        <EmptyState
          title="No distributions"
          description="No distribution has this load balancer as an origin."
        />
      }
      columnDefinitions={[
        {
          id: 'id',
          header: 'Distribution',
          isRowHeader: true,
          cell: ({ id }) => <RouterLink href={cloudFrontPaths.distribution(id)}>{id}</RouterLink>,
        },
        { id: 'name', header: 'Name', cell: ({ name }) => orEmpty(name) },
        {
          id: 'domainName',
          header: 'Domain name',
          cell: ({ domainName }) => <CopyableValue value={domainName} label="Domain name" />,
        },
        {
          id: 'state',
          header: 'Status',
          cell: ({ isEnabled }) => (isEnabled ? 'Enabled' : 'Disabled'),
        },
      ]}
    />
  );
}
