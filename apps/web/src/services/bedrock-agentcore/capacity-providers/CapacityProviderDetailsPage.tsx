import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { formatList } from '../components/value-lists';
import { formatSeconds } from '../runtime/runtime-format';
import { runtimePaths } from '../runtime/runtime-paths';
import { StatusCell } from '../tools/components/StatusCell';
import { StatusReasons } from '../tools/components/StatusReasons';
import { isSettling, NO_CHANGE_WHILE_SETTLING } from '../tools/tools-format';
import {
  CAPACITY_LIMITATION,
  formatEncryption,
  formatGib,
  formatIops,
  formatOperatingSystem,
  formatOtherSettings,
  formatThroughput,
  MONITORING_LABELS,
  RESERVATION_PREFERENCE_LABELS,
} from './capacity-format';
import { capacityPaths } from './capacity-paths';
import { useAttachedAgentVersions, useCapacityProvider } from './capacity-queries';
import type { AttachedAgentVersion, CapacityProvider } from './capacity-types';
import { DeleteCapacityProviderModal, EditCapacityProviderModal } from './CapacityProviderModals';
import { CapacityProviderNotFound } from './CapacityProviderNotFound';

const NESTED_VIRTUALIZATION_LABELS = { ENABLED: 'Enabled', DISABLED: 'Disabled' };

const VERSION_COLUMNS: TableProps.ColumnDefinition<AttachedAgentVersion>[] = [
  {
    id: 'agentId',
    header: 'Agent runtime ID',
    cell: ({ agentId }) => <RouterLink href={runtimePaths.agent(agentId)}>{agentId}</RouterLink>,
    sortingField: 'agentId',
    isRowHeader: true,
  },
  { id: 'version', header: 'Version', cell: ({ version }) => version, sortingField: 'version' },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }) => <StatusCell status={status} />,
    sortingField: 'status',
  },
];

function ProviderDetails({ provider }: { provider: CapacityProvider }) {
  const { operatorRoleArn } = provider;
  return (
    <Container header={<Header variant="h2">Capacity provider details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Capacity provider ID', value: provider.id },
          { label: 'ARN', value: <CopyableValue label="ARN" value={provider.arn} /> },
          { label: 'Status', value: <StatusCell status={provider.status} /> },
          { label: 'Description', value: provider.description ?? EMPTY_VALUE },
          {
            label: 'Infrastructure role',
            value: operatorRoleArn ? (
              <CopyableValue label="Infrastructure role" value={operatorRoleArn} />
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'Created', value: formatDateTime(provider.createdAt) },
          { label: 'Last updated', value: formatDateTime(provider.updatedAt) },
        ]}
      />
    </Container>
  );
}

function Infrastructure({ provider }: { provider: CapacityProvider }) {
  const { monitoring, capacityReservation } = provider;
  const preference = capacityReservation?.preference;
  const nestedVirtualization = provider.otherLaunchSettings.cpuOptions?.nestedVirtualization;
  const otherSettings = formatOtherSettings(provider.otherLaunchSettings);
  return (
    <Container header={<Header variant="h2">Infrastructure</Header>}>
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Operating system', value: formatOperatingSystem(provider.operatingSystem) },
            { label: 'Allowed instance types', value: formatList(provider.instanceTypes) },
            { label: 'Subnets', value: formatList(provider.subnetIds) },
            { label: 'Security groups', value: formatList(provider.securityGroupIds) },
            {
              label: 'Idle instance timeout',
              value: formatSeconds(provider.idleInstanceTimeoutSeconds),
            },
            { label: 'Instance max lifetime', value: formatSeconds(provider.maxLifetimeSeconds) },
            {
              label: 'Monitoring',
              value: monitoring ? MONITORING_LABELS[monitoring] : EMPTY_VALUE,
            },
            { label: 'SSH key', value: provider.keyPairName ?? EMPTY_VALUE },
            { label: 'Instance profile', value: provider.instanceProfileArn ?? EMPTY_VALUE },
            {
              label: 'Capacity reservation preference',
              value: preference ? RESERVATION_PREFERENCE_LABELS[preference] : EMPTY_VALUE,
            },
            {
              label: 'Nested virtualization',
              value: nestedVirtualization
                ? NESTED_VIRTUALIZATION_LABELS[nestedVirtualization]
                : EMPTY_VALUE,
            },
            { label: 'Capacity Reservation ID', value: capacityReservation?.id ?? EMPTY_VALUE },
            {
              label: 'Capacity Reservation resource group',
              value: capacityReservation?.resourceGroupArn ?? EMPTY_VALUE,
            },
          ]}
        />
        {otherSettings !== '' && (
          <Box color="text-body-secondary">
            Settings that Playground does not show: {otherSettings}.
          </Box>
        )}
      </SpaceBetween>
    </Container>
  );
}

function RootVolume({ rootVolume }: Pick<CapacityProvider, 'rootVolume'>) {
  return (
    <Container header={<Header variant="h2">Root volume</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Free disk space', value: formatGib(rootVolume?.freeSpaceGiB) },
          { label: 'Volume type', value: rootVolume?.volumeType ?? EMPTY_VALUE },
          { label: 'IOPS', value: formatIops(rootVolume?.iops) },
          { label: 'Throughput', value: formatThroughput(rootVolume?.throughput) },
          { label: 'Encryption', value: formatEncryption(rootVolume?.encrypted) },
          { label: 'AWS KMS key', value: rootVolume?.kmsKeyArn ?? EMPTY_VALUE },
        ]}
      />
    </Container>
  );
}

function Volumes({ volumes }: Pick<CapacityProvider, 'volumes'>) {
  return (
    <Table
      items={volumes}
      trackBy="name"
      variant="container"
      ariaLabels={{ tableLabel: 'Storage configurations' }}
      header={<Header counter={`(${volumes.length})`}>Storage configurations</Header>}
      empty={
        <EmptyState
          title="No volumes"
          description="This capacity provider has no volumes for agents to mount."
        />
      }
      columnDefinitions={[
        { id: 'name', header: 'Name', cell: ({ name }) => name, isRowHeader: true },
        { id: 'size', header: 'Volume size', cell: ({ sizeGiB }) => formatGib(sizeGiB) },
        { id: 'type', header: 'Volume type', cell: ({ volumeType }) => volumeType ?? EMPTY_VALUE },
        { id: 'iops', header: 'IOPS', cell: ({ iops }) => formatIops(iops) },
        {
          id: 'throughput',
          header: 'Throughput',
          cell: ({ throughput }) => formatThroughput(throughput),
        },
        {
          id: 'encryption',
          header: 'Encryption',
          cell: ({ encrypted }) => formatEncryption(encrypted),
        },
        { id: 'kmsKey', header: 'AWS KMS key', cell: ({ kmsKeyArn }) => kmsKeyArn ?? EMPTY_VALUE },
        {
          id: 'snapshot',
          header: 'Snapshot ID',
          cell: ({ snapshotId }) => snapshotId ?? EMPTY_VALUE,
        },
      ]}
    />
  );
}

/** Built without a capture: the settings and the agent versions that run on them. */
export function CapacityProviderDetailsPage() {
  const { capacityProviderId = '' } = useParams();
  const navigate = useNavigate();
  const { data: provider, error, refetch } = useCapacityProvider(capacityProviderId);
  const versions = useAttachedAgentVersions(capacityProviderId);
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const isBusy = provider !== undefined && isSettling(provider.status);
  const buttonState = {
    disabled: !provider || isBusy,
    disabledReason: isBusy ? NO_CHANGE_WHILE_SETTLING : undefined,
  };

  if (isNotFound(error)) return <CapacityProviderNotFound id={capacityProviderId} />;

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="capacity provider"
          onRetry={() => void refetch()}
        />
      );
    }
    if (!provider) return <LoadingState text="Loading capacity provider" />;
    return (
      <SpaceBetween size="l">
        <Alert type="info">{CAPACITY_LIMITATION}</Alert>
        <StatusReasons
          status={provider.status}
          reasons={provider.statusReason ? [provider.statusReason] : []}
        />
        <ProviderDetails provider={provider} />
        <Infrastructure provider={provider} />
        <RootVolume rootVolume={provider.rootVolume} />
        <Volumes volumes={provider.volumes} />
        <ResourceTable
          title="Agent versions"
          variant="container"
          query={versions}
          columnDefinitions={VERSION_COLUMNS}
          getKey={({ agentId, version }) => `${agentId}:${version}`}
          getName={({ agentId, version }) => `${agentId} version ${version}`}
          getSearchTexts={({ agentId }) => [agentId]}
          emptyTitle="No agent versions"
          emptyDescription="No version of an agent uses this capacity provider."
        />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button {...buttonState} onClick={() => setDialog('delete')}>
                Delete
              </Button>
              <Button {...buttonState} onClick={() => setDialog('edit')}>
                Edit
              </Button>
              <Button
                disabled={!provider}
                onClick={() => navigate(capacityPaths.duplicate(capacityProviderId))}
              >
                Duplicate
              </Button>
            </SpaceBetween>
          }
        >
          {provider?.name ?? capacityProviderId}
        </Header>
      }
    >
      {renderContent()}
      {dialog === 'edit' && (
        <EditCapacityProviderModal id={capacityProviderId} onDismiss={() => setDialog(null)} />
      )}
      {dialog === 'delete' && provider && (
        <DeleteCapacityProviderModal
          provider={provider}
          onDismiss={() => setDialog(null)}
          onDeleted={() => navigate(capacityPaths.list)}
        />
      )}
    </ContentLayout>
  );
}
