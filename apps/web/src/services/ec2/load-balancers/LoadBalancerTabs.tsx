import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { RouterLink } from '../../../components/RouterLink';
import { SubnetLink, VpcLink } from '../../vpc/components/network-links';
import { ec2Paths } from '../ec2-paths';
import { formatValue, MISSING_VALUE } from '../ec2-format';
import { useSecurityGroupOptions } from '../shared/network-queries';
import { ElbTagsTab } from './ElbTags';
import { formatAttribute, LOAD_BALANCER_ATTRIBUTES } from './load-balancer-format';
import type { Elbv2LoadBalancerType, LoadBalancerSummary } from './load-balancer-types';
import { loadBalancersApi } from './load-balancers-api';
import {
  useLoadBalancerAttributes,
  useLoadBalancerTags,
  useLoadBalancingMutation,
} from './load-balancers-queries';
import { IntegrationsTab } from './IntegrationsTab';
import { LoadBalancerDetails } from './LoadBalancerDetails';
import { LoadBalancerMonitoringTab } from './LoadBalancerMonitoringTab';
import { EditLoadBalancerAttributesModal, EditSecurityGroupsModal } from './LoadBalancerModals';
import { ListenersTab } from './ListenersTab';
import { ResourceMapTab } from './ResourceMapTab';
import { canEditSecurityGroups } from './use-load-balancer-actions';

const ATTRIBUTE_COLUMNS = 2;

export function NetworkMappingTab({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Network mapping</Header>}>
        <KeyValuePairs
          columns={ATTRIBUTE_COLUMNS}
          items={[
            { label: 'VPC', value: <VpcLink vpcId={loadBalancer.vpcId} /> },
            {
              label: 'Load balancer IP address type',
              value: formatValue(loadBalancer.ipAddressType),
            },
          ]}
        />
      </Container>
      <Table
        items={loadBalancer.availabilityZones}
        trackBy="zoneName"
        header={
          <Header variant="h2" counter={`(${loadBalancer.availabilityZones.length})`}>
            Mappings
          </Header>
        }
        empty={<EmptyState title="No mappings" description="No Availability Zones are mapped." />}
        columnDefinitions={[
          { id: 'zone', header: 'Zone', cell: (zone) => zone.zoneName, isRowHeader: true },
          {
            id: 'subnet',
            header: 'Subnet',
            cell: (zone) => <SubnetLink subnetId={zone.subnetId} />,
          },
          {
            id: 'ipv4',
            header: 'IPv4 address',
            cell: () => (loadBalancer.type === 'classic' ? MISSING_VALUE : 'Assigned by AWS'),
          },
        ]}
      />
    </SpaceBetween>
  );
}

export function SecurityTab({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const groups = useSecurityGroupOptions(loadBalancer.vpcId ?? undefined);
  const [editing, setEditing] = useState(false);
  const editable = canEditSecurityGroups(loadBalancer);
  const rows = loadBalancer.securityGroups.map((groupId) => {
    const group = groups.data?.find((candidate) => candidate.groupId === groupId);
    return { groupId, name: group?.groupName ?? null, description: group?.description ?? null };
  });

  return (
    <SpaceBetween size="m">
      {!editable && (
        <Alert type="info">
          Security groups can&apos;t be added to a Network Load Balancer that was created without
          them.
        </Alert>
      )}
      <Table
        items={rows}
        trackBy="groupId"
        header={
          <Header
            variant="h2"
            counter={`(${rows.length})`}
            actions={editable && <Button onClick={() => setEditing(true)}>Edit</Button>}
          >
            Security groups
          </Header>
        }
        empty={
          <EmptyState
            title="No security groups"
            description="This load balancer has no security groups."
          />
        }
        columnDefinitions={[
          {
            id: 'groupId',
            header: 'Security group ID',
            cell: (row) => (
              <RouterLink href={ec2Paths.securityGroup(row.groupId)}>{row.groupId}</RouterLink>
            ),
            isRowHeader: true,
          },
          { id: 'name', header: 'Name', cell: (row) => formatValue(row.name) },
          { id: 'description', header: 'Description', cell: (row) => formatValue(row.description) },
        ]}
      />
      {editing && (
        <EditSecurityGroupsModal loadBalancer={loadBalancer} onDismiss={() => setEditing(false)} />
      )}
    </SpaceBetween>
  );
}

function AttributesTab({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const attributes = useLoadBalancerAttributes(loadBalancer.name);
  const [editing, setEditing] = useState(false);
  const definitions = LOAD_BALANCER_ATTRIBUTES[loadBalancer.type as Elbv2LoadBalancerType];

  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button disabled={!attributes.data} onClick={() => setEditing(true)}>
              Edit
            </Button>
          }
        >
          Attributes
        </Header>
      }
    >
      {attributes.isPending && <LoadingState text="Loading attributes" />}
      {attributes.error && (
        <Alert type="error" header="Failed to load the attributes">
          {attributes.error.message}
        </Alert>
      )}
      {attributes.data && (
        <KeyValuePairs
          columns={ATTRIBUTE_COLUMNS}
          items={definitions.map((definition) => ({
            label: definition.label,
            value: formatAttribute(definition, attributes.data),
          }))}
        />
      )}
      {editing && (
        <EditLoadBalancerAttributesModal
          loadBalancer={loadBalancer}
          onDismiss={() => setEditing(false)}
        />
      )}
    </Container>
  );
}

function TagsTab({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const tags = useLoadBalancerTags(loadBalancer.name);
  const save = useLoadBalancingMutation((next: Parameters<typeof loadBalancersApi.setTags>[1]) =>
    loadBalancersApi.setTags(loadBalancer.name, next),
  );
  return <ElbTagsTab tags={tags} onSave={save.mutateAsync} />;
}

/** The tabs of an Application, Network or Gateway Load Balancer; the split panel adds Details. */
export function LoadBalancerTabs({
  loadBalancer,
  inSplitPanel = false,
}: {
  loadBalancer: LoadBalancerSummary;
  inSplitPanel?: boolean;
}) {
  const tabs: TabsProps.Tab[] = [
    ...(inSplitPanel
      ? [
          {
            id: 'details',
            label: 'Details',
            content: <LoadBalancerDetails loadBalancer={loadBalancer} />,
          },
        ]
      : []),
    {
      id: 'listeners',
      label: 'Listeners and rules',
      content: <ListenersTab loadBalancer={loadBalancer} />,
    },
    {
      id: 'network-mapping',
      label: 'Network mapping',
      content: <NetworkMappingTab loadBalancer={loadBalancer} />,
    },
    ...(loadBalancer.type === 'gateway'
      ? []
      : [
          {
            id: 'security',
            label: 'Security',
            content: <SecurityTab loadBalancer={loadBalancer} />,
          },
        ]),
    {
      id: 'resource-map',
      label: 'Resource map',
      content: <ResourceMapTab loadBalancer={loadBalancer} />,
    },
    // The emulator publishes no metrics for a Gateway Load Balancer
    ...(loadBalancer.type === 'gateway'
      ? []
      : [
          {
            id: 'monitoring',
            label: 'Monitoring',
            content: <LoadBalancerMonitoringTab loadBalancer={loadBalancer} />,
          },
        ]),
    ...(loadBalancer.type === 'application'
      ? [
          {
            id: 'integrations',
            label: 'Integrations',
            content: <IntegrationsTab loadBalancer={loadBalancer} />,
          },
        ]
      : []),
    {
      id: 'attributes',
      label: 'Attributes',
      content: <AttributesTab loadBalancer={loadBalancer} />,
    },
    { id: 'tags', label: 'Tags', content: <TagsTab loadBalancer={loadBalancer} /> },
  ];
  return <Tabs tabs={tabs} ariaLabel="Load balancer details" />;
}
