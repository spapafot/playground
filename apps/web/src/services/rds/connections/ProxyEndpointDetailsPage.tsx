import Box from '@cloudscape-design/components/box';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { RdsStatusIndicator } from '../components/RdsStatusIndicator';
import { formatPort } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { formatEndpoint, formatTargetRole } from './connections-format';
import { useProxyEndpoint } from './connections-queries';
import type { ProxyEndpoint } from './connections-types';
import { DeleteProxyEndpointModal } from './proxy-endpoints/DeleteProxyEndpointModal';
import { EditProxyEndpointModal } from './proxy-endpoints/EditProxyEndpointModal';
import { defaultEndpointReason } from './proxy-endpoints/proxy-endpoint-form';

function EndpointConfiguration({ endpoint }: { endpoint: ProxyEndpoint }) {
  return (
    <Container header={<Header variant="h2">Proxy endpoint configuration</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Proxy endpoint name', value: endpoint.name },
          { label: 'Status', value: <RdsStatusIndicator status={endpoint.status} /> },
          {
            label: 'Proxy',
            value: (
              <RouterLink href={rdsPaths.proxy(endpoint.proxyName)}>
                {endpoint.proxyName}
              </RouterLink>
            ),
          },
          {
            label: 'Endpoint',
            value: endpoint.endpoint ? (
              <CopyableValue label="Endpoint" value={formatEndpoint(endpoint.endpoint)} />
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'Port', value: formatPort(endpoint.endpoint?.port) },
          { label: 'Target role', value: formatTargetRole(endpoint.targetRole) },
          { label: 'Default endpoint', value: endpoint.isDefault ? 'Yes' : 'No' },
          { label: 'VPC', value: endpoint.vpcId ?? EMPTY_VALUE },
          {
            label: 'Subnets',
            value:
              endpoint.subnetIds.length > 0 ? (
                <SpaceBetween size="xxxs">
                  {endpoint.subnetIds.map((subnetId) => (
                    <Box key={subnetId}>{subnetId}</Box>
                  ))}
                </SpaceBetween>
              ) : (
                EMPTY_VALUE
              ),
          },
          {
            label: 'VPC security groups',
            value: endpoint.securityGroupIds.join(', ') || EMPTY_VALUE,
          },
          {
            label: 'Proxy endpoint ARN',
            value: <CopyableValue label="Proxy endpoint ARN" value={endpoint.arn} />,
          },
          { label: 'Created', value: formatDateTime(endpoint.createdAt) },
        ]}
      />
    </Container>
  );
}

/** Proxy endpoint details (built without a capture). */
export function ProxyEndpointDetailsPage() {
  const { name: proxyName = '', endpointName = '' } = useParams();
  const navigate = useNavigate();
  const endpoint = useProxyEndpoint(proxyName, endpointName);
  const [openDialog, setOpenDialog] = useState<'edit' | 'delete' | null>(null);

  if (endpoint.isPending) return <LoadingState text="Loading proxy endpoint" />;
  if (isNotFound(endpoint.error)) {
    return (
      <NotFoundState
        title="Proxy endpoint not found"
        message={`The proxy endpoint ${endpointName} of proxy ${proxyName} doesn't exist or was deleted.`}
        backHref={rdsPaths.proxy(proxyName)}
        backText={`Go to proxy ${proxyName}`}
      />
    );
  }
  if (endpoint.error) {
    return (
      <ResourceErrorAlert
        error={endpoint.error}
        resourceLabel="proxy endpoint"
        onRetry={() => void endpoint.refetch()}
      />
    );
  }
  const lockedReason = defaultEndpointReason(endpoint.data);

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <ButtonDropdown
            items={[
              {
                id: 'edit',
                text: 'Edit',
                disabled: Boolean(lockedReason),
                disabledReason: lockedReason,
              },
              {
                id: 'delete',
                text: 'Delete',
                disabled: Boolean(lockedReason),
                disabledReason: lockedReason,
              },
            ]}
            onItemClick={({ detail }) => setOpenDialog(detail.id === 'edit' ? 'edit' : 'delete')}
          >
            Actions
          </ButtonDropdown>
        }
      >
        {endpointName}
      </Header>
      <EndpointConfiguration endpoint={endpoint.data} />
      {openDialog === 'edit' && (
        <EditProxyEndpointModal
          proxyName={proxyName}
          endpointName={endpointName}
          onDismiss={() => setOpenDialog(null)}
          onSaved={(name) => {
            setOpenDialog(null);
            if (name !== endpointName) {
              navigate(rdsPaths.proxyEndpoint(proxyName, name), { replace: true });
            }
          }}
        />
      )}
      {openDialog === 'delete' && (
        <DeleteProxyEndpointModal
          proxyName={proxyName}
          endpointName={endpointName}
          onDismiss={() => setOpenDialog(null)}
          onDeleted={() => navigate(rdsPaths.proxy(proxyName))}
        />
      )}
    </SpaceBetween>
  );
}
