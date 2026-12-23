import { useCollection } from '@cloudscape-design/collection-hooks';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatValue } from '../../ec2/ec2-format';
import { formatEndpointType } from './endpoint-format';
import type { EndpointService } from './endpoints-api';
import { useEndpointServices } from './endpoints-queries';

const PAGE_SIZE = 10;
const AWS_OWNER = 'amazon';

const COLUMNS: TableProps.ColumnDefinition<EndpointService>[] = [
  {
    id: 'serviceName',
    header: 'Service name',
    cell: (service) => service.serviceName,
    sortingField: 'serviceName',
    isRowHeader: true,
  },
  { id: 'owner', header: 'Owner', cell: (service) => formatValue(service.owner) },
  {
    id: 'serviceType',
    header: 'Type',
    cell: (service) => formatEndpointType(service.serviceType),
    sortingField: 'serviceType',
  },
];

/** S3 is listed as a gateway and as an interface service, so the name alone is not unique. */
function serviceKey(service: EndpointService): string {
  return `${service.serviceName} ${service.serviceType ?? ''}`;
}

interface ServicesTableProps {
  selected: EndpointService | null;
  errorText?: string;
  onChange: (service: EndpointService | null) => void;
}

/** "Services" of the create form: the AWS services an endpoint can connect to. */
export function ServicesTable({ selected, errorText, onChange }: ServicesTableProps) {
  const services = useEndpointServices();
  // The endpoint services of this account have a category of their own
  const all = (services.data ?? []).filter(({ owner }) => owner === AWS_OWNER);
  const collection = useCollection(all, {
    filtering: {
      empty: <EmptyState title="No services" description="This Region offers no services." />,
      noMatch: <EmptyState title="No matches" description="We can't find a match." />,
      filteringFunction: (service, text) =>
        `${service.serviceName} ${service.owner ?? ''} ${formatEndpointType(service.serviceType)}`
          .toLowerCase()
          .includes(text.trim().toLowerCase()),
    },
    sorting: {},
    pagination: { pageSize: PAGE_SIZE },
  });

  if (services.error) {
    return (
      <ResourceErrorAlert
        error={services.error}
        resourceLabel="services"
        onRetry={() => void services.refetch()}
      />
    );
  }
  return (
    // Enter in the search box would submit the form around the table
    <div onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}>
      <Table
        {...collection.collectionProps}
        items={collection.items}
        columnDefinitions={COLUMNS}
        trackBy={serviceKey}
        loading={services.isPending}
        loadingText="Loading services"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => onChange(detail.selectedItems[0] ?? null)}
        ariaLabels={{
          selectionGroupLabel: 'Service selection',
          itemSelectionLabel: (_selection, service) =>
            `Select ${service.serviceName} (${formatEndpointType(service.serviceType)})`,
        }}
        header={
          <Header variant="h2" counter={`(${selected ? 1 : 0}/${all.length})`}>
            Services
          </Header>
        }
        filter={
          <TextFilter
            {...collection.filterProps}
            filteringPlaceholder="Find services"
            filteringAriaLabel="Find services"
          />
        }
        pagination={<Pagination {...collection.paginationProps} />}
        footer={errorText && <StatusIndicator type="error">{errorText}</StatusIndicator>}
      />
    </div>
  );
}
