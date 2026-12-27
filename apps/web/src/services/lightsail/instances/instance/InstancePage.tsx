import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { DeleteResourceTab } from '../../components/DeleteResourceTab';
import { ResourceStateIndicator } from '../../components/ResourceStateIndicator';
import { ResourceTagsTab } from '../../components/ResourceTagsTab';
import { formatLocation, formatPrice } from '../../lightsail-format';
import { lightsailPaths, TAB_SEARCH_PARAM } from '../../lightsail-paths';
import { lightsailQueryKeys, useBundles, useRegion } from '../../lightsail-queries';
import { InstanceMetricsTab } from '../../monitoring/InstanceMetricsTab';
import { DELETE_INSTANCE_DESCRIPTION, useRunInstanceAction } from '../instance-actions';
import { formatBlueprint, formatIpAddressType, formatPlan, orDash } from '../instances-format';
import { isInstanceTransitional, useDeleteInstance, useInstance } from '../instances-queries';
import type { InstanceDetail } from '../instances-types';
import { ConnectTab } from './ConnectTab';
import { HistoryTab } from './HistoryTab';
import { NetworkingTab } from './NetworkingTab';
import { SnapshotsTab } from './SnapshotsTab';
import { StorageTab } from './StorageTab';
import { LightsailNotFound } from '../../components/LightsailNotFound';

const TAB_IDS = [
  'connect',
  'metrics',
  'networking',
  'storage',
  'snapshots',
  'tags',
  'history',
  'delete',
] as const;
type InstanceTabId = (typeof TAB_IDS)[number];
const DEFAULT_TAB: InstanceTabId = 'connect';

function readTab(searchParams: URLSearchParams): InstanceTabId {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return TAB_IDS.find((id) => id === tab) ?? DEFAULT_TAB;
}

function InstanceHeaderActions({ instance }: { instance: InstanceDetail }) {
  const { run, isPending } = useRunInstanceAction();
  const isBusy = isPending || isInstanceTransitional(instance.state);
  return (
    <DoubleClickGuard>
      <SpaceBetween direction="horizontal" size="xs">
        {instance.state === 'stopped' ? (
          <Button disabled={isBusy} onClick={() => run(instance.name, 'start')}>
            Start
          </Button>
        ) : (
          <Button
            disabled={isBusy || instance.state !== 'running'}
            onClick={() => run(instance.name, 'stop')}
          >
            Stop
          </Button>
        )}
        <Button
          disabled={isBusy || instance.state !== 'running'}
          onClick={() => run(instance.name, 'reboot')}
        >
          Reboot
        </Button>
      </SpaceBetween>
    </DoubleClickGuard>
  );
}

function InstanceSummaryContainer({ instance }: { instance: InstanceDetail }) {
  const region = useRegion();
  const bundles = useBundles();
  const bundle = bundles.data?.find((candidate) => candidate.bundleId === instance.bundleId);
  const regionDisplayName = region.data?.displayName ?? instance.location.regionName;

  return (
    <Container>
      <KeyValuePairs
        columns={4}
        items={[
          { label: 'State', value: <ResourceStateIndicator state={instance.state} /> },
          { label: 'Location', value: formatLocation(instance.location, regionDisplayName) },
          { label: 'Public IPv4 address', value: orDash(instance.publicIpAddress) },
          { label: 'Private IPv4 address', value: orDash(instance.privateIpAddress) },
          { label: 'IPv6 address', value: orDash(instance.ipv6Addresses[0]) },
          {
            label: 'Networking type',
            value: (
              <SpaceBetween size="xxs">
                <span>{formatIpAddressType(instance.ipAddressType)}</span>
                <RouterLink href={lightsailPaths.networkingType(instance.name)}>
                  Change networking type
                </RouterLink>
              </SpaceBetween>
            ),
          },
          {
            label: 'Plan',
            value: bundle
              ? `${formatPrice(bundle.price)} USD per month`
              : orDash(instance.bundleId),
          },
          { label: 'Created', value: formatDateTime(instance.createdAt) },
        ]}
      />
    </Container>
  );
}

/**
 * The instance page (built without a capture): the header with Stop / Start and Reboot, a
 * summary, then the console's tabs in ?tab=.
 */
export function InstancePage() {
  const { name = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const deleteInstance = useDeleteInstance();
  // Paused once the delete starts, so the invalidation does not refetch the deleted instance
  const instance = useInstance(name, deleteInstance.isIdle || deleteInstance.isError);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const activeTab = readTab(searchParams);

  if (isNotFound(instance.error)) {
    return (
      <LightsailNotFound
        title="Instance not found"
        message={`The instance ${name} does not exist. It may have been deleted.`}
        backHref={lightsailPaths.instances}
        backText="View instances"
      />
    );
  }

  function confirmDelete(): void {
    deleteInstance.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the instance ${name}.` });
        navigate(lightsailPaths.instances);
      },
      onError: (error) => reportError(error, `Failed to delete ${name}`),
    });
  }

  function renderContent(data: InstanceDetail) {
    const tabs: TabsProps.Tab[] = [
      { id: 'connect', label: 'Connect', content: <ConnectTab instance={data} /> },
      // Between Connect and Networking, as in the console
      {
        id: 'metrics',
        label: 'Metrics',
        content: <InstanceMetricsTab instanceName={data.name} />,
      },
      { id: 'networking', label: 'Networking', content: <NetworkingTab instance={data} /> },
      { id: 'storage', label: 'Storage', content: <StorageTab instance={data} /> },
      { id: 'snapshots', label: 'Snapshots', content: <SnapshotsTab instance={data} /> },
      {
        id: 'tags',
        label: 'Tags',
        content: (
          <ResourceTagsTab
            resourceName={data.name}
            tags={data.tags}
            invalidates={[lightsailQueryKeys.instances]}
          />
        ),
      },
      { id: 'history', label: 'History', content: <HistoryTab instanceName={data.name} /> },
      {
        id: 'delete',
        label: 'Delete',
        content: (
          <DeleteResourceTab
            resourceType="instance"
            resourceName={data.name}
            description={DELETE_INSTANCE_DESCRIPTION}
            isDeleting={deleteInstance.isPending}
            onDelete={confirmDelete}
          />
        ),
      },
    ];
    return (
      <SpaceBetween size="l">
        <InstanceSummaryContainer instance={data} />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(lightsailPaths.instance(name, detail.activeTabId), { replace: true })
          }
          tabs={tabs}
        />
      </SpaceBetween>
    );
  }

  const data = instance.data;
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={data ? `${formatBlueprint(data)} · ${formatPlan(data)}` : undefined}
          actions={data ? <InstanceHeaderActions instance={data} /> : undefined}
        >
          {name}
        </Header>
      }
    >
      {instance.error ? (
        <ResourceErrorAlert
          error={instance.error}
          resourceLabel="the instance"
          onRetry={() => void instance.refetch()}
        />
      ) : data ? (
        renderContent(data)
      ) : (
        <LoadingState text="Loading instance" />
      )}
    </ContentLayout>
  );
}
