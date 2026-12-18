import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { QueryState } from '../components/QueryState';
import { roleNameFromArn } from '../lambda-format';
import { externalPaths, lambdaPaths } from '../lambda-paths';
import {
  useDeleteNetworkConnector,
  useNetworkConnector,
  type NetworkConnectorDetail,
} from './network-connectors-api';
import { NetworkConnectorState } from './NetworkConnectorState';
import { CONNECTOR_TYPE_LABEL } from './NetworkConnectorListPage';

const RESOURCE_TYPE_LABELS = {
  MicroVm: 'MicroVMs',
  WebFunction: 'Web Functions',
} as const;
const PROTOCOL_LABELS = { IPv4: 'IPv4', DualStack: 'Dual-stack' } as const;

function ConnectorDetails({ connector }: { connector: NetworkConnectorDetail }) {
  const roleName = connector.operatorRoleArn ? roleNameFromArn(connector.operatorRoleArn) : null;
  return (
    <Container header={<Header variant="h2">Network connector details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'State', value: <NetworkConnectorState state={connector.state} /> },
          { label: 'State reason', value: connector.stateReason ?? EMPTY_VALUE },
          { label: 'ID', value: connector.id },
          { label: 'ARN', value: <CopyableValue label="ARN" value={connector.arn} /> },
          { label: 'Type', value: CONNECTOR_TYPE_LABEL },
          { label: 'Latest version', value: connector.latestVersion ?? EMPTY_VALUE },
          {
            label: 'Network connector operator role',
            value: roleName ? (
              <RouterLink href={externalPaths.iamRole(roleName)}>{roleName}</RouterLink>
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'VPC', value: connector.vpcId ?? EMPTY_VALUE },
          { label: 'Subnets', value: connector.subnetIds.join(', ') || EMPTY_VALUE },
          {
            label: 'Security groups',
            value: connector.securityGroupIds.join(', ') || EMPTY_VALUE,
          },
          {
            label: 'Network protocol',
            value: connector.networkProtocol
              ? PROTOCOL_LABELS[connector.networkProtocol]
              : EMPTY_VALUE,
          },
          {
            label: 'Associated compute resource type',
            value: connector.computeResourceType
              ? RESOURCE_TYPE_LABELS[connector.computeResourceType]
              : 'MicroVMs and Web Functions',
          },
          { label: 'Last modified', value: formatDateTime(connector.lastModified) },
        ]}
      />
    </Container>
  );
}

function VersionsTable({ connector }: { connector: NetworkConnectorDetail }) {
  return (
    <Table
      items={connector.versions}
      trackBy="version"
      variant="container"
      columnDefinitions={[
        { id: 'version', header: 'Version', cell: (item) => item.version, isRowHeader: true },
        {
          id: 'state',
          header: 'State',
          cell: (item) => (item.state ? <NetworkConnectorState state={item.state} /> : EMPTY_VALUE),
        },
        { id: 'reason', header: 'State reason', cell: (item) => item.stateReason ?? EMPTY_VALUE },
        {
          id: 'lastModified',
          header: 'Last modified',
          cell: (item) => formatDateTime(item.lastModified),
        },
      ]}
      header={
        <Header
          variant="h2"
          counter={`(${connector.versions.length})`}
          description="Every change to the settings makes a new version."
        >
          Versions
        </Header>
      }
    />
  );
}

export function NetworkConnectorDetailPage() {
  const { connector: name = '' } = useParams();
  const navigate = useNavigate();
  const query = useNetworkConnector(name);
  const deleteConnector = useDeleteNetworkConnector();
  const [isDeleting, setIsDeleting] = useState(false);
  return (
    <>
      <QueryState
        query={query}
        resourceLabel="network connector"
        notFound={{
          name: name,
          backHref: lambdaPaths.networkConnectors,
          backText: 'Go to Network connectors',
        }}
      >
        {(connector) => (
          <SpaceBetween size="l">
            <Header
              variant="h1"
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button onClick={() => setIsDeleting(true)}>Delete</Button>
                  <Button onClick={() => navigate(lambdaPaths.editNetworkConnector(name))}>
                    Edit
                  </Button>
                </SpaceBetween>
              }
            >
              {connector.name}
            </Header>
            <ConnectorDetails connector={connector} />
            <VersionsTable connector={connector} />
          </SpaceBetween>
        )}
      </QueryState>
      {/* Outside QueryState: the refetch after the delete fails, which would close the dialog
          before its success message */}
      {isDeleting && (
        <DeleteResourceModal
          resourceType="network connector"
          name={name}
          resourceKey={name}
          mutation={deleteConnector}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(lambdaPaths.networkConnectors)}
        />
      )}
    </>
  );
}
