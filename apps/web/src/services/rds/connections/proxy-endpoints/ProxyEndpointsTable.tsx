import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../../components/CopyableValue';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { RdsStatusIndicator } from '../../components/RdsStatusIndicator';
import { rdsPaths } from '../../rds-paths';
import { formatEndpoint, formatTargetRole } from '../connections-format';
import { useProxyEndpoints } from '../connections-queries';
import type { ProxyEndpoint } from '../connections-types';
import { DeleteProxyEndpointModal } from './DeleteProxyEndpointModal';
import { EditProxyEndpointModal } from './EditProxyEndpointModal';
import { defaultEndpointReason } from './proxy-endpoint-form';

/** "Proxy endpoints" of the proxy details page (built without a capture). */
export function ProxyEndpointsTable({ proxyName }: { proxyName: string }) {
  const navigate = useNavigate();
  const endpoints = useProxyEndpoints(proxyName);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  // It holds the name, as the list loses the row of a renamed or deleted endpoint before it closes
  const [dialog, setDialog] = useState<{ action: 'edit' | 'delete'; name: string } | null>(null);
  const items = endpoints.data ?? [];
  const selected = items.find(({ name }) => name === selectedName);
  const lockedReason = defaultEndpointReason(selected);

  function open(action: 'edit' | 'delete'): void {
    if (selected) setDialog({ action, name: selected.name });
  }

  return (
    <>
      <Table
        variant="container"
        items={items}
        trackBy="name"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedName(detail.selectedItems[0]?.name ?? null)}
        loading={endpoints.isPending}
        loadingText="Loading proxy endpoints"
        ariaLabels={{
          tableLabel: 'Proxy endpoints',
          selectionGroupLabel: 'Items selection',
          itemSelectionLabel: (_selection, endpoint) => `Select ${endpoint.name}`,
        }}
        header={
          <Header
            counter={`(${items.length})`}
            description="Your applications connect to the proxy through one of its endpoints."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh proxy endpoints"
                  loading={endpoints.isFetching && !endpoints.isPending}
                  onClick={() => void endpoints.refetch()}
                />
                <Button
                  disabled={!selected || Boolean(lockedReason)}
                  disabledReason={lockedReason}
                  ariaLabel="Edit proxy endpoint"
                  onClick={() => open('edit')}
                >
                  Edit
                </Button>
                <Button
                  disabled={!selected || Boolean(lockedReason)}
                  disabledReason={lockedReason}
                  ariaLabel="Delete proxy endpoint"
                  onClick={() => open('delete')}
                >
                  Delete
                </Button>
                <Button onClick={() => navigate(rdsPaths.createProxyEndpoint(proxyName))}>
                  Create proxy endpoint
                </Button>
              </SpaceBetween>
            }
          >
            Proxy endpoints
          </Header>
        }
        empty={endpoints.error ? endpoints.error.message : 'No proxy endpoints'}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Proxy endpoint name',
            cell: (endpoint: ProxyEndpoint) => (
              <RouterLink href={rdsPaths.proxyEndpoint(proxyName, endpoint.name)}>
                {endpoint.name}
              </RouterLink>
            ),
            isRowHeader: true,
          },
          {
            id: 'status',
            header: 'Status',
            cell: (endpoint) => <RdsStatusIndicator status={endpoint.status} />,
          },
          {
            id: 'role',
            header: 'Target role',
            cell: (endpoint) => formatTargetRole(endpoint.targetRole),
          },
          {
            id: 'default',
            header: 'Default',
            cell: (endpoint) => (endpoint.isDefault ? 'Yes' : 'No'),
          },
          {
            id: 'endpoint',
            header: 'Endpoint',
            cell: (endpoint) =>
              endpoint.endpoint ? (
                <CopyableValue
                  label={`Endpoint of ${endpoint.name}`}
                  value={formatEndpoint(endpoint.endpoint)}
                />
              ) : (
                EMPTY_VALUE
              ),
          },
          { id: 'vpc', header: 'VPC', cell: (endpoint) => endpoint.vpcId ?? EMPTY_VALUE },
        ]}
      />
      {dialog?.action === 'edit' && (
        <EditProxyEndpointModal
          proxyName={proxyName}
          endpointName={dialog.name}
          onDismiss={() => setDialog(null)}
          onSaved={(name) => {
            setSelectedName(name);
            setDialog(null);
          }}
        />
      )}
      {dialog?.action === 'delete' && (
        <DeleteProxyEndpointModal
          proxyName={proxyName}
          endpointName={dialog.name}
          onDismiss={() => setDialog(null)}
          onDeleted={() => setDialog(null)}
        />
      )}
    </>
  );
}
