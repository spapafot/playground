import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { DeleteResourceTab } from '../../components/DeleteResourceTab';
import { Ipv6NetworkingContainer } from '../../components/Ipv6NetworkingContainer';
import { ResourceStateIndicator } from '../../components/ResourceStateIndicator';
import { ResourceTagsTab } from '../../components/ResourceTagsTab';
import { formatLocation } from '../../lightsail-format';
import { lightsailPaths, TAB_SEARCH_PARAM } from '../../lightsail-paths';
import { lightsailQueryKeys, useRegion } from '../../lightsail-queries';
import {
  formatIpAddressType,
  formatPorts,
  formatProtocol,
  formatTargetCount,
} from '../networking-format';
import {
  useDeleteLoadBalancer,
  useLoadBalancer,
  useSetLoadBalancerIpAddressType,
} from '../networking-queries';
import type { LoadBalancerSummary } from '../networking-types';
import { HealthChecksTab } from './HealthChecksTab';
import { InboundTrafficTab } from './InboundTrafficTab';
import { SessionPersistenceTab } from './SessionPersistenceTab';
import { TargetInstancesTab } from './TargetInstancesTab';
import { LightsailNotFound } from '../../components/LightsailNotFound';

const TAB_IDS = [
  'targets',
  'inbound',
  'health',
  'sessions',
  'networking',
  'tags',
  'delete',
] as const;
type LoadBalancerTabId = (typeof TAB_IDS)[number];
const DEFAULT_TAB: LoadBalancerTabId = 'targets';

function readTab(searchParams: URLSearchParams): LoadBalancerTabId {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return TAB_IDS.find((id) => id === tab) ?? DEFAULT_TAB;
}

function LoadBalancerSummaryContainer({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const region = useRegion();
  const regionDisplayName = region.data?.displayName ?? loadBalancer.location.regionName;
  return (
    <Container>
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={4}
          items={[
            { label: 'State', value: <ResourceStateIndicator state={loadBalancer.state} /> },
            {
              label: 'DNS name',
              value: loadBalancer.dnsName ? (
                <CopyableValue label="DNS name" value={loadBalancer.dnsName} />
              ) : (
                EMPTY_VALUE
              ),
            },
            { label: 'Protocol', value: formatProtocol(loadBalancer.protocol) },
            { label: 'Public ports', value: formatPorts(loadBalancer.publicPorts) },
            {
              label: 'Target instances',
              value: formatTargetCount(loadBalancer.instanceHealthSummary.length),
            },
            { label: 'IP address type', value: formatIpAddressType(loadBalancer.ipAddressType) },
            { label: 'Location', value: formatLocation(loadBalancer.location, regionDisplayName) },
            { label: 'Created', value: formatDateTime(loadBalancer.createdAt) },
          ]}
        />
        <Alert type="info" header="No traffic in the emulator">
          The DNS name ends in .lb.lightsail.local and does not resolve, and the emulator runs no
          health checks, so attached instances stay &quot;Initial&quot;. Targets, certificates and
          settings change as in Lightsail. Metrics are left out: the emulator records none.
        </Alert>
      </SpaceBetween>
    </Container>
  );
}

/**
 * The load balancer page (built without a capture): a summary, then the Target instances,
 * Inbound traffic, Health checks, Session persistence, Networking, Tags and Delete tabs in ?tab=.
 */
export function LoadBalancerPage() {
  const { name = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const deleteLoadBalancer = useDeleteLoadBalancer();
  const setIpAddressType = useSetLoadBalancerIpAddressType();
  // Paused once the delete starts, so the invalidation does not refetch the deleted resource
  const loadBalancer = useLoadBalancer(
    name,
    deleteLoadBalancer.isIdle || deleteLoadBalancer.isError,
  );
  const { notify } = useNotifications();
  const reportError = useReportError();
  const activeTab = readTab(searchParams);

  if (isNotFound(loadBalancer.error)) {
    return (
      <LightsailNotFound
        title="Load balancer not found"
        message={`The load balancer ${name} does not exist. It may have been deleted.`}
        backHref={lightsailPaths.networking}
        backText="View networking"
      />
    );
  }

  function confirmDelete(): void {
    deleteLoadBalancer.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the load balancer ${name}.` });
        navigate(lightsailPaths.networking);
      },
      onError: (error) => reportError(error, `Failed to delete ${name}`),
    });
  }

  function renderContent(data: LoadBalancerSummary) {
    const tabs: TabsProps.Tab[] = [
      {
        id: 'targets',
        label: 'Target instances',
        content: <TargetInstancesTab loadBalancer={data} />,
      },
      {
        id: 'inbound',
        label: 'Inbound traffic',
        content: <InboundTrafficTab loadBalancer={data} />,
      },
      { id: 'health', label: 'Health checks', content: <HealthChecksTab loadBalancer={data} /> },
      {
        id: 'sessions',
        label: 'Session persistence',
        content: <SessionPersistenceTab loadBalancer={data} />,
      },
      {
        id: 'networking',
        label: 'Networking',
        content: (
          <Ipv6NetworkingContainer
            resourceType="load balancer"
            resourceName={data.name}
            ipAddressType={data.ipAddressType}
            setIpAddressType={setIpAddressType}
          />
        ),
      },
      {
        id: 'tags',
        label: 'Tags',
        content: (
          <ResourceTagsTab
            resourceName={data.name}
            tags={data.tags}
            invalidates={[lightsailQueryKeys.loadBalancers]}
          />
        ),
      },
      {
        id: 'delete',
        label: 'Delete',
        content: (
          <DeleteResourceTab
            resourceType="load balancer"
            resourceName={data.name}
            description="Deleting the load balancer also deletes its SSL/TLS certificates. The target instances keep running. A load balancer that is a distribution's origin can't be deleted until the distribution uses another origin."
            isDeleting={deleteLoadBalancer.isPending}
            onDelete={confirmDelete}
          />
        ),
      },
    ];
    return (
      <SpaceBetween size="l">
        <LoadBalancerSummaryContainer loadBalancer={data} />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(lightsailPaths.loadBalancer(name, detail.activeTabId), { replace: true })
          }
          tabs={tabs}
        />
      </SpaceBetween>
    );
  }

  const data = loadBalancer.data;
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={
            data
              ? `${formatProtocol(data.protocol)} · ${data.publicPorts.length === 1 ? 'port' : 'ports'} ${formatPorts(data.publicPorts)}`
              : undefined
          }
        >
          {name}
        </Header>
      }
    >
      {loadBalancer.error ? (
        <ResourceErrorAlert
          error={loadBalancer.error}
          resourceLabel="the load balancer"
          onRetry={() => void loadBalancer.refetch()}
        />
      ) : data ? (
        renderContent(data)
      ) : (
        <LoadingState text="Loading load balancer" />
      )}
    </ContentLayout>
  );
}
