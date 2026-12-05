import Table, { type TableProps } from '@cloudscape-design/components/table';

import { useEmulatorConnection, useServices } from '../../api/queries';
import type { ServiceSummary } from '../../api/types';
import { ResourceErrorAlert } from '../../components/ResourceErrorAlert';
import { RouterLink } from '../../components/RouterLink';
import { ServiceIcon } from '../../components/ServiceIcon';
import { DEFAULT_REGION, EMPTY_VALUE } from '../../config';
import { serviceRegistry } from '../../services/registry';
import type { ServiceDefinition } from '../../services/types';
import { formatRegionName } from '../../shell/regions';
import { ResourcesHelp } from './ConsoleHomeHelp';
import { WIDGET_CATALOG } from './widget-catalog';
import { WidgetFrame, type WidgetProps } from './WidgetFrame';

const TITLE = WIDGET_CATALOG.resources.title;

interface ResourceRow {
  service: ServiceDefinition;
  summary: ServiceSummary | undefined;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ResourceRow>[] = [
  {
    id: 'service',
    header: 'Service',
    cell: ({ service }) => (
      <span className="playground-resource-service">
        <ServiceIcon icon={service.icon} />
        <RouterLink href={service.homePath}>{service.documentTitleName}</RouterLink>
      </span>
    ),
    isRowHeader: true,
  },
  {
    id: 'resourceType',
    header: 'Resource type',
    cell: ({ summary }) => summary?.resourceLabel ?? EMPTY_VALUE,
  },
  {
    id: 'count',
    header: 'Count',
    // A null count means the API could not count that service's resources.
    cell: ({ summary }) => summary?.resourceCount ?? EMPTY_VALUE,
  },
];

export function ResourcesWidget({ onRemove }: WidgetProps) {
  const { data: summaries, error, isPending, refetch } = useServices();
  const { health } = useEmulatorConnection();
  const regionName = formatRegionName(health?.region ?? DEFAULT_REGION);
  const rows: ResourceRow[] = serviceRegistry.map((service) => ({
    service,
    summary: summaries?.find((summary) => summary.id === service.id),
  }));

  return (
    <WidgetFrame
      title={TITLE}
      description={`Region: ${regionName}`}
      helpContent={<ResourcesHelp />}
      onRemove={onRemove}
    >
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="resource counts"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        variant="borderless"
        ariaLabels={{ tableLabel: TITLE }}
        items={rows}
        columnDefinitions={COLUMN_DEFINITIONS}
        trackBy={(row) => row.service.id}
        loading={isPending}
        loadingText="Loading resource counts"
      />
    </WidgetFrame>
  );
}
