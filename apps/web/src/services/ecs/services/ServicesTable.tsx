import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { matchCountText } from '../../../utils/match-count';
import { formatSelectionCounter } from '../../../utils/table-text';
import { formatCompute, formatEcsStatus, statusIndicatorType } from '../clusters/clusters-format';
import { useServices } from '../clusters/clusters-queries';
import type { ServiceSummary } from '../clusters/clusters-types';
import { ecsPaths } from '../ecs-paths';
import { DeleteServiceModal } from './DeleteServiceModal';

function columnDefinitions(cluster: string): TableProps.ColumnDefinition<ServiceSummary>[] {
  return [
    {
      id: 'serviceName',
      header: 'Service name',
      cell: (service) => (
        <RouterLink href={ecsPaths.service(cluster, service.serviceName)}>
          {service.serviceName}
        </RouterLink>
      ),
      sortingField: 'serviceName',
      isRowHeader: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (service) => (
        <StatusIndicator type={statusIndicatorType(service.status)}>
          {formatEcsStatus(service.status)}
        </StatusIndicator>
      ),
      sortingField: 'status',
    },
    {
      id: 'serviceType',
      header: 'Service type',
      cell: (service) => service.schedulingStrategy ?? EMPTY_VALUE,
    },
    {
      id: 'tasks',
      header: 'Deployments and tasks',
      cell: (service) => `${service.runningCount}/${service.desiredCount} Tasks running`,
    },
    {
      id: 'lastDeployment',
      header: 'Last deployment',
      cell: (service) =>
        service.rolloutState ? (
          <StatusIndicator type={statusIndicatorType(service.rolloutState)}>
            {formatEcsStatus(service.rolloutState)}
          </StatusIndicator>
        ) : (
          EMPTY_VALUE
        ),
    },
    {
      id: 'taskDefinition',
      header: 'Task definition',
      cell: (service) =>
        service.taskDefinition ? (
          <RouterLink href={ecsPaths.taskDefinition(service.taskDefinition)}>
            {service.taskDefinition}
          </RouterLink>
        ) : (
          EMPTY_VALUE
        ),
    },
    {
      id: 'launchType',
      header: 'Launch type',
      cell: (service) => formatCompute(service.launchType, service.capacityProviderStrategy),
    },
  ];
}

function matchesService(service: ServiceSummary, filteringText: string): boolean {
  return service.serviceName.toLowerCase().includes(filteringText.trim().toLowerCase());
}

/** The cluster's Services tab, built without a capture. */
export function ServicesTable({ cluster }: { cluster: string }) {
  const navigate = useNavigate();
  const { data: services, error, isPending, isFetching, refetch } = useServices(cluster);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Held here, not read from the selection: the refreshed list drops the deleted row
  const [deletingService, setDeletingService] = useState<string | null>(null);
  const createButton = (
    <Button onClick={() => navigate(ecsPaths.createService(cluster))}>Create</Button>
  );

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(services ?? [], {
      filtering: {
        filteringFunction: matchesService,
        empty: (
          <EmptyState
            title="No services"
            description="No services to display."
            action={createButton}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No services match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'serviceName' } } },
      selection: { trackBy: 'serviceName', keepSelection: true },
    });

  const selected = collectionProps.selectedItems?.[0];

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="services" onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions(cluster)}
        resizableColumns
        selectionType="single"
        trackBy="serviceName"
        loading={isPending}
        loadingText="Loading services"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Service selection',
          itemSelectionLabel: (_selection, service) => `Select ${service.serviceName}`,
          tableLabel: 'Services',
        }}
        header={
          <Header
            counter={formatSelectionCounter(services?.length ?? 0, selected !== undefined)}
            info={<InfoLink topic="Services" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh services"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={!selected}
                  onClick={() => selected && setDeletingService(selected.serviceName)}
                >
                  Delete service
                </Button>
                <Button
                  disabled={!selected}
                  onClick={() =>
                    selected && navigate(ecsPaths.updateService(cluster, selected.serviceName))
                  }
                >
                  Update
                </Button>
                <Button variant="primary" onClick={() => navigate(ecsPaths.createService(cluster))}>
                  Create
                </Button>
              </SpaceBetween>
            }
          >
            Services
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Filter services"
            filteringAriaLabel="Filter services"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (pageNumber) => `Page ${pageNumber}`,
            }}
          />
        }
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="services"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deletingService !== null && (
        <DeleteServiceModal
          cluster={cluster}
          serviceName={deletingService}
          onDismiss={() => setDeletingService(null)}
          onDeleted={() => {
            setDeletingService(null);
            actions.setSelectedItems([]);
          }}
        />
      )}
    </SpaceBetween>
  );
}
