import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { formatYesNo } from '../vpc-format';
import { vpcPaths } from '../vpc-paths';
import { formatRouteOrigin, RouteDestination, RouteStatus, RouteTarget } from './route-display';
import type { RouteSummary, RouteTableSummary } from './route-table-types';
import { matchCountText } from '../../../utils/match-count';

type IpVersion = 'both' | 'ipv4' | 'ipv6';

const IP_VERSION_OPTIONS: ReadonlyArray<SelectProps.Option & { value: IpVersion }> = [
  { value: 'both', label: 'Both' },
  { value: 'ipv4', label: 'IPv4' },
  { value: 'ipv6', label: 'IPv6' },
];

/** Prefix list routes carry both families, so they show under every IP version. */
function matchesIpVersion(route: RouteSummary, ipVersion: IpVersion): boolean {
  if (ipVersion === 'both' || route.destinationType === 'prefix-list') return true;
  return route.destinationType === ipVersion;
}

const COLUMNS: TableProps.ColumnDefinition<RouteSummary>[] = [
  {
    id: 'destination',
    header: 'Destination',
    cell: (route) => <RouteDestination route={route} />,
    sortingField: 'destination',
    isRowHeader: true,
  },
  { id: 'target', header: 'Target', cell: (route) => <RouteTarget route={route} /> },
  { id: 'status', header: 'Status', cell: (route) => <RouteStatus state={route.state} /> },
  { id: 'propagated', header: 'Propagated', cell: (route) => formatYesNo(route.propagated) },
  { id: 'origin', header: 'Route Origin', cell: (route) => formatRouteOrigin(route.origin) },
];

/** The Routes tab: "Routes (<n>)", the IP version select, "Filter routes" and "Edit routes". */
export function RoutesTable({ routeTable }: { routeTable: RouteTableSummary }) {
  const navigate = useNavigate();
  const [ipVersion, setIpVersion] = useState<IpVersion>('both');
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const routes = routeTable.routes.filter((route) => matchesIpVersion(route, ipVersion));
  const collection = useCollection(routes, {
    filtering: {
      empty: <EmptyState title="No routes" description="This route table has no routes." />,
      noMatch: <EmptyState title="No matches" description="We can't find a match." />,
      filteringFunction: (route, text) => {
        const needle = text.trim().toLowerCase();
        return [route.destination, route.targetId ?? '', route.state ?? '', route.origin ?? '']
          .join(' ')
          .toLowerCase()
          .includes(needle);
      },
    },
    sorting: {},
    pagination: { pageSize },
  });

  return (
    <Table
      {...collection.collectionProps}
      items={collection.items}
      trackBy="destination"
      columnDefinitions={COLUMNS}
      ariaLabels={{ tableLabel: 'Routes' }}
      header={
        <Header
          counter={`(${routes.length})`}
          // As captured: the IP version select sits next to "Edit routes", the filter below
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              {/* Keeps the label inside the select on one line */}
              <div style={{ minWidth: 160 }}>
                <Select
                  ariaLabel="IP version"
                  inlineLabelText="IP version"
                  options={IP_VERSION_OPTIONS}
                  selectedOption={
                    IP_VERSION_OPTIONS.find((option) => option.value === ipVersion) ?? null
                  }
                  onChange={({ detail }) =>
                    setIpVersion((detail.selectedOption.value as IpVersion) ?? 'both')
                  }
                />
              </div>
              <Button onClick={() => navigate(vpcPaths.editRoutes(routeTable.routeTableId))}>
                Edit routes
              </Button>
            </SpaceBetween>
          }
        >
          Routes
        </Header>
      }
      filter={
        <TextFilter
          {...collection.filterProps}
          filteringPlaceholder="Filter routes"
          filteringAriaLabel="Filter routes"
          countText={
            collection.filterProps.filteringText
              ? matchCountText(collection.filteredItemsCount)
              : undefined
          }
        />
      }
      pagination={<Pagination {...collection.paginationProps} />}
      preferences={
        <TablePreferences
          pageSize={pageSize}
          resourceLabel="routes"
          onPageSizeChange={setPageSize}
        />
      }
    />
  );
}
