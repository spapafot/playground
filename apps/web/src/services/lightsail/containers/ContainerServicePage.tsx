import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { DeleteResourceTab } from '../components/DeleteResourceTab';
import { ResourceStateIndicator } from '../components/ResourceStateIndicator';
import { ResourceTagsTab } from '../components/ResourceTagsTab';
import { formatLocation, formatPrice } from '../lightsail-format';
import { lightsailPaths, TAB_SEARCH_PARAM } from '../lightsail-paths';
import { lightsailQueryKeys, useContainerPowers, useRegion } from '../lightsail-queries';
import { CapacityTab } from './CapacityTab';
import {
  DELETE_CONTAINER_SERVICE_DESCRIPTION,
  useSetServiceDisabled,
} from './container-service-actions';
import { formatCapacity } from './containers-format';
import {
  isContainerServiceTransitional,
  useContainerService,
  useDeleteContainerService,
} from './containers-queries';
import type { ContainerServiceDetail } from './containers-types';
import { CustomDomainsTab } from './CustomDomainsTab';
import { DeploymentsTab } from './DeploymentsTab';
import { LightsailNotFound } from '../components/LightsailNotFound';

const TAB_IDS = ['deployments', 'capacity', 'domains', 'tags', 'delete'] as const;
type ContainerServiceTabId = (typeof TAB_IDS)[number];
const DEFAULT_TAB: ContainerServiceTabId = 'deployments';
const DISABLED_STATE = 'DISABLED';

function readTab(searchParams: URLSearchParams): ContainerServiceTabId {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return TAB_IDS.find((id) => id === tab) ?? DEFAULT_TAB;
}

function copyable(label: string, value: string | null) {
  return value ? <CopyableValue label={label} value={value} /> : EMPTY_VALUE;
}

function ServiceHeaderActions({ service }: { service: ContainerServiceDetail }) {
  const { setDisabled, isPending } = useSetServiceDisabled();
  const isBusy = isPending || isContainerServiceTransitional(service.state);
  const isDisabled = service.state === DISABLED_STATE;
  return (
    <DoubleClickGuard>
      <Button disabled={isBusy} onClick={() => setDisabled(service.name, !isDisabled)}>
        {isDisabled ? 'Enable' : 'Disable'}
      </Button>
    </DoubleClickGuard>
  );
}

function ServiceSummary({ service }: { service: ContainerServiceDetail }) {
  const region = useRegion();
  const powers = useContainerPowers();
  const power = powers.data?.find((candidate) => candidate.name === service.power);
  const regionDisplayName = region.data?.displayName ?? service.location.regionName;

  return (
    <Container>
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={4}
          items={[
            {
              label: 'State',
              value: (
                <SpaceBetween size="xxxs">
                  <ResourceStateIndicator state={service.state} />
                  {service.stateDetail?.message && (
                    <Box variant="small">{service.stateDetail.message}</Box>
                  )}
                </SpaceBetween>
              ),
            },
            { label: 'Capacity', value: formatCapacity(service.power, service.scale, power) },
            {
              label: 'Monthly cost',
              value: power
                ? `${formatPrice(power.price * service.scale)} USD per month`
                : EMPTY_VALUE,
            },
            { label: 'Location', value: formatLocation(service.location, regionDisplayName) },
            { label: 'Public domain', value: copyable('Public domain', service.url) },
            {
              label: 'Private domain',
              value: copyable('Private domain', service.privateDomainName),
            },
            { label: 'Principal ARN', value: copyable('Principal ARN', service.principalArn) },
            { label: 'Created', value: formatDateTime(service.createdAt) },
          ]}
        />
        <Alert type="info" header="No container runtime in the emulator">
          The emulator runs no containers, so the public domain answers 501 Not Implemented while a
          container is the public endpoint, and 404 without one. Deployments, capacity and states
          change as in Lightsail.
        </Alert>
      </SpaceBetween>
    </Container>
  );
}

/**
 * The container service page (built without a capture): the header with Disable / Enable, a
 * summary, then the Deployments, Capacity, Custom domains, Tags and Delete tabs in ?tab=.
 */
export function ContainerServicePage() {
  const { name = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const deleteService = useDeleteContainerService();
  // Paused once the delete starts, so the invalidation does not refetch the deleted service
  const service = useContainerService(name, deleteService.isIdle || deleteService.isError);
  const powers = useContainerPowers();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const activeTab = readTab(searchParams);

  if (isNotFound(service.error)) {
    return (
      <LightsailNotFound
        title="Container service not found"
        message={`The container service ${name} does not exist. It may have been deleted.`}
        backHref={lightsailPaths.containers}
        backText="View container services"
      />
    );
  }

  function confirmDelete(): void {
    deleteService.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the container service ${name}.` });
        navigate(lightsailPaths.containers);
      },
      onError: (error) => reportError(error, `Failed to delete ${name}`),
    });
  }

  function renderContent(data: ContainerServiceDetail) {
    const tabs: TabsProps.Tab[] = [
      { id: 'deployments', label: 'Deployments', content: <DeploymentsTab service={data} /> },
      { id: 'capacity', label: 'Capacity', content: <CapacityTab service={data} /> },
      { id: 'domains', label: 'Custom domains', content: <CustomDomainsTab service={data} /> },
      {
        id: 'tags',
        label: 'Tags',
        content: (
          <ResourceTagsTab
            resourceName={data.name}
            tags={data.tags}
            invalidates={[lightsailQueryKeys.containerServices]}
          />
        ),
      },
      {
        id: 'delete',
        label: 'Delete',
        content: (
          <DeleteResourceTab
            resourceType="container service"
            resourceName={data.name}
            description={DELETE_CONTAINER_SERVICE_DESCRIPTION}
            isDeleting={deleteService.isPending}
            onDelete={confirmDelete}
          />
        ),
      },
    ];
    return (
      <SpaceBetween size="l">
        <ServiceSummary service={data} />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(lightsailPaths.containerService(name, detail.activeTabId), { replace: true })
          }
          tabs={tabs}
        />
      </SpaceBetween>
    );
  }

  const data = service.data;
  const power = powers.data?.find((candidate) => candidate.name === data?.power);
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={data ? formatCapacity(data.power, data.scale, power) : undefined}
          actions={data ? <ServiceHeaderActions service={data} /> : undefined}
        >
          {name}
        </Header>
      }
    >
      {service.error ? (
        <ResourceErrorAlert
          error={service.error}
          resourceLabel="the container service"
          onRetry={() => void service.refetch()}
        />
      ) : data ? (
        renderContent(data)
      ) : (
        <LoadingState text="Loading container service" />
      )}
    </ContentLayout>
  );
}
