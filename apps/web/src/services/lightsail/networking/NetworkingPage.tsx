import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { HomeHeader } from '../components/HomeHeader';
import { LandingCards, type LandingCard } from '../components/LandingCards';
import { ResourceStateIndicator } from '../components/ResourceStateIndicator';
import { useStaticIps } from '../instances/instances-queries';
import type { StaticIpSummary } from '../instances/instances-types';
import { formatLocation, formatTag, matchesFilter } from '../lightsail-format';
import { lightsailPaths } from '../lightsail-paths';
import { useRegion } from '../lightsail-queries';
import type { LightsailLocation, LightsailTag } from '../lightsail-types';
import { formatOriginType, formatTargetCount, matchCountText } from './networking-format';
import { useDistributions, useLoadBalancers } from './networking-queries';
import type { DistributionSummary, LoadBalancerSummary } from './networking-types';

const LANDING_CARDS: readonly LandingCard[] = [
  {
    title: 'Static IP',
    description: 'A static IP is a fixed, public IP address that you can attach to an instance.',
    createText: 'Create static IP',
    createHref: lightsailPaths.createStaticIp,
  },
  {
    title: 'Distribution',
    description:
      'A content delivery network (CDN) distribution speeds up the delivery of your content to your users around the world.',
    createText: 'Create distribution',
    createHref: lightsailPaths.createDistribution,
  },
  {
    title: 'Load balancer',
    description:
      'A load balancer adds redundancy and increases capacity by distributing traffic to multiple instances.',
    createText: 'Create load balancer',
    createHref: lightsailPaths.createLoadBalancer,
  },
];

interface FilterableResource {
  name: string;
  location: LightsailLocation;
  tags?: readonly LightsailTag[];
}

function searchableTexts(
  resource: FilterableResource,
  type: string,
  regionDisplayName: string,
  extra: readonly (string | null)[] = [],
): (string | null)[] {
  return [
    resource.name,
    type,
    resource.location.regionName,
    formatLocation(resource.location, regionDisplayName),
    ...(resource.tags ?? []).map(formatTag),
    ...extra,
  ];
}

interface SectionProps<Item> {
  title: string;
  /** The plural in sentences: "static IPs", "load balancers". */
  pluralLabel: string;
  createText: string;
  createHref: string;
  items: Item[];
  total: number;
  isFiltered: boolean;
  onClearFilter: () => void;
  columnDefinitions: TableProps.ColumnDefinition<Item>[];
  emptyText: string;
}

function ResourceSection<Item extends { name: string }>({
  title,
  pluralLabel,
  createText,
  createHref,
  items,
  total,
  isFiltered,
  onClearFilter,
  columnDefinitions,
  emptyText,
}: SectionProps<Item>) {
  const followLink = useFollowLink();
  return (
    <Table
      items={items}
      trackBy="name"
      variant="container"
      ariaLabels={{ tableLabel: title }}
      header={
        <Header
          variant="h2"
          counter={`(${total})`}
          actions={
            <Button variant="primary" href={createHref} onFollow={followLink}>
              {createText}
            </Button>
          }
        >
          {title}
        </Header>
      }
      columnDefinitions={columnDefinitions}
      empty={
        isFiltered ? (
          <EmptyState
            title="No matches"
            description={`No ${pluralLabel} match the filter.`}
            action={<Button onClick={onClearFilter}>Clear filter</Button>}
          />
        ) : (
          <EmptyState
            title={`No ${pluralLabel}`}
            description={emptyText}
            action={
              <Button href={createHref} onFollow={followLink}>
                {createText}
              </Button>
            }
          />
        )
      }
    />
  );
}

function staticIpColumns(
  regionDisplayName: string,
): TableProps.ColumnDefinition<StaticIpSummary>[] {
  return [
    {
      id: 'name',
      header: 'Name',
      isRowHeader: true,
      cell: (staticIp) => (
        <RouterLink href={lightsailPaths.staticIp(staticIp.name)}>{staticIp.name}</RouterLink>
      ),
    },
    { id: 'address', header: 'IP address', cell: (staticIp) => staticIp.ipAddress ?? EMPTY_VALUE },
    {
      id: 'attachedTo',
      header: 'Attached to',
      cell: (staticIp) =>
        staticIp.attachedTo ? (
          <RouterLink href={lightsailPaths.instance(staticIp.attachedTo)}>
            {staticIp.attachedTo}
          </RouterLink>
        ) : (
          EMPTY_VALUE
        ),
    },
    {
      id: 'location',
      header: 'Location',
      cell: (staticIp) => formatLocation(staticIp.location, regionDisplayName),
    },
  ];
}

const LOAD_BALANCER_COLUMNS: TableProps.ColumnDefinition<LoadBalancerSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    isRowHeader: true,
    cell: (loadBalancer) => (
      <RouterLink href={lightsailPaths.loadBalancer(loadBalancer.name)}>
        {loadBalancer.name}
      </RouterLink>
    ),
  },
  {
    id: 'dnsName',
    header: 'DNS name',
    cell: (loadBalancer) => loadBalancer.dnsName ?? EMPTY_VALUE,
  },
  {
    id: 'state',
    header: 'State',
    cell: (loadBalancer) => <ResourceStateIndicator state={loadBalancer.state} />,
  },
  {
    id: 'targets',
    header: 'Target instances',
    cell: (loadBalancer) => formatTargetCount(loadBalancer.instanceHealthSummary.length),
  },
];

const DISTRIBUTION_COLUMNS: TableProps.ColumnDefinition<DistributionSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    isRowHeader: true,
    cell: (distribution) => (
      <RouterLink href={lightsailPaths.distribution(distribution.name)}>
        {distribution.name}
      </RouterLink>
    ),
  },
  {
    id: 'domain',
    header: 'Domain name',
    cell: (distribution) => distribution.domainName ?? EMPTY_VALUE,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (distribution) => (
      <ResourceStateIndicator state={distribution.isEnabled ? distribution.status : 'Disabled'} />
    ),
  },
  {
    id: 'origin',
    header: 'Origin',
    cell: (distribution) =>
      distribution.origin
        ? `${distribution.origin.name} (${formatOriginType(distribution.origin.resourceType)})`
        : EMPTY_VALUE,
  },
];

/**
 * The Networking page: the captured landing while there are no static IPs, load balancers or
 * distributions, else one table per resource type (built without a capture) under the
 * home-style filter.
 */
export function NetworkingPage() {
  const [filterText, setFilterText] = useState('');
  const staticIps = useStaticIps();
  const loadBalancers = useLoadBalancers();
  const distributions = useDistributions();
  const region = useRegion();
  const regionDisplayName = region.data?.displayName ?? region.data?.name ?? '';

  const allStaticIps = staticIps.data ?? [];
  const allLoadBalancers = loadBalancers.data ?? [];
  const allDistributions = distributions.data ?? [];
  const visibleStaticIps = allStaticIps.filter((staticIp) =>
    matchesFilter(
      filterText,
      searchableTexts(staticIp, 'static IP', regionDisplayName, [
        staticIp.ipAddress,
        staticIp.attachedTo,
      ]),
    ),
  );
  const visibleLoadBalancers = allLoadBalancers.filter((loadBalancer) =>
    matchesFilter(
      filterText,
      searchableTexts(loadBalancer, 'load balancer', regionDisplayName, [loadBalancer.dnsName]),
    ),
  );
  const visibleDistributions = allDistributions.filter((distribution) =>
    matchesFilter(
      filterText,
      searchableTexts(distribution, 'distribution', regionDisplayName, [
        distribution.domainName,
        distribution.origin?.name ?? null,
      ]),
    ),
  );
  const isFiltered = filterText.trim() !== '';
  const matchCount =
    visibleStaticIps.length + visibleLoadBalancers.length + visibleDistributions.length;

  function renderContent() {
    const queries = [
      { query: staticIps, label: 'static IPs' },
      { query: loadBalancers, label: 'load balancers' },
      { query: distributions, label: 'distributions' },
    ];
    if (queries.some(({ query }) => query.isPending)) {
      return <LoadingState text="Loading networking resources" />;
    }
    // A list that failed shows its alert in its own place; the lists that loaded still show
    const errorAlert = (index: number) => {
      const entry = queries[index];
      if (!entry?.query.error) return null;
      const { query, label } = entry;
      return query.error ? (
        <ResourceErrorAlert
          error={query.error}
          resourceLabel={label}
          onRetry={() => void query.refetch()}
        />
      ) : null;
    };
    const hasFailure = queries.some(({ query }) => query.error);
    const resourceCount = allStaticIps.length + allLoadBalancers.length + allDistributions.length;
    if (!hasFailure && resourceCount === 0) {
      return (
        <LandingCards
          heading="Connect your project!"
          description="Networking resources allow you to specify how users and outside services connect to your Lightsail resources. They can be used to specify routing of internet traffic, speed up the delivery of your content, improve redundancy, and increase the capacity of your resources."
          cards={LANDING_CARDS}
        />
      );
    }
    const shared = { isFiltered, onClearFilter: () => setFilterText('') };
    return (
      <SpaceBetween size="l">
        {errorAlert(0) ?? (
          <ResourceSection
            title="Static IPs"
            pluralLabel="static IPs"
            createText="Create static IP"
            createHref={lightsailPaths.createStaticIp}
            items={visibleStaticIps}
            total={allStaticIps.length}
            columnDefinitions={staticIpColumns(regionDisplayName)}
            emptyText="Create a static IP to give an instance a fixed public address."
            {...shared}
          />
        )}
        {errorAlert(1) ?? (
          <ResourceSection
            title="Load balancers"
            pluralLabel="load balancers"
            createText="Create load balancer"
            createHref={lightsailPaths.createLoadBalancer}
            items={visibleLoadBalancers}
            total={allLoadBalancers.length}
            columnDefinitions={LOAD_BALANCER_COLUMNS}
            emptyText="Create a load balancer to spread traffic across instances."
            {...shared}
          />
        )}
        {errorAlert(2) ?? (
          <ResourceSection
            title="Distributions"
            pluralLabel="distributions"
            createText="Create distribution"
            createHref={lightsailPaths.createDistribution}
            items={visibleDistributions}
            total={allDistributions.length}
            columnDefinitions={DISTRIBUTION_COLUMNS}
            emptyText="Create a distribution to cache your content closer to your users."
            {...shared}
          />
        )}
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <HomeHeader
          filterText={filterText}
          onFilterChange={setFilterText}
          countText={matchCountText(matchCount)}
        />
      }
    >
      {renderContent()}
    </ContentLayout>
  );
}
