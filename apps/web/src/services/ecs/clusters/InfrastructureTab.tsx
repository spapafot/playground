import Header from '@cloudscape-design/components/header';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../config';
import { formatEcsStatus, statusIndicatorType } from './clusters-format';
import type { ClusterDetail } from './clusters-types';

interface CapacityProviderRow {
  name: string;
  type: string | null;
  status: string | null;
  base: number | null;
  weight: number | null;
}

function toRows(cluster: ClusterDetail): CapacityProviderRow[] {
  return cluster.capacityProviderDetails.map((provider) => {
    const strategy = cluster.defaultCapacityProviderStrategy.find(
      (item) => item.capacityProvider === provider.name,
    );
    return { ...provider, base: strategy?.base ?? null, weight: strategy?.weight ?? null };
  });
}

/**
 * The cluster's capacity providers with their share of the default strategy, built without a
 * capture. Container instances are left out: Playground's clusters are Fargate only.
 */
export function InfrastructureTab({ cluster }: { cluster: ClusterDetail }) {
  const rows = toRows(cluster);

  return (
    <Table
      items={rows}
      trackBy="name"
      header={
        <Header
          counter={`(${rows.length})`}
          info={<InfoLink topic="Capacity providers" />}
          description="The default capacity provider strategy places tasks that name no launch type or strategy: Base tasks first, then the rest by Weight."
        >
          Capacity providers
        </Header>
      }
      columnDefinitions={[
        { id: 'name', header: 'Capacity provider', cell: (row) => row.name, isRowHeader: true },
        { id: 'type', header: 'Type', cell: (row) => row.type ?? EMPTY_VALUE },
        {
          id: 'status',
          header: 'Status',
          cell: (row) =>
            row.status ? (
              <StatusIndicator type={statusIndicatorType(row.status)}>
                {formatEcsStatus(row.status)}
              </StatusIndicator>
            ) : (
              EMPTY_VALUE
            ),
        },
        { id: 'base', header: 'Base', cell: (row) => row.base ?? EMPTY_VALUE },
        { id: 'weight', header: 'Weight', cell: (row) => row.weight ?? EMPTY_VALUE },
      ]}
      empty={
        <EmptyState title="No capacity providers" description="No capacity providers to display." />
      }
    />
  );
}
