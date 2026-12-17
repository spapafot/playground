import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { HomeHeader } from '../components/HomeHeader';
import { formatTag, matchesFilter } from '../lightsail-format';
import { lightsailPaths } from '../lightsail-paths';
import { formatRecordCount, matchCountText, userRecords } from './domains-format';
import { useDomains } from './domains-queries';
import type { DomainSummary } from './domains-types';

const CREATE_ZONE_DESCRIPTION =
  'A DNS zone contains the domain name system (DNS) records for your domain. By creating a DNS zone, you can easily map your registered domain and its subdomains to your Lightsail resources. If you have a domain registered elsewhere, you can add it to Lightsail by creating a DNS zone.';

function searchableTexts(domain: DomainSummary): string[] {
  return [domain.name, 'DNS zone', 'domain', ...domain.tags.map(formatTag)];
}

/** The captured landing: "Create a DNS Zone" ("Register a domain" is left out). */
function CreateZoneSection() {
  const followLink = useFollowLink();
  return (
    <Container header={<Header variant="h2">Create a DNS Zone</Header>}>
      <SpaceBetween size="m">
        <Box variant="p">{CREATE_ZONE_DESCRIPTION}</Box>
        <Box>
          <Button href={lightsailPaths.createDomain} onFollow={followLink}>
            Create DNS zone
          </Button>
        </Box>
      </SpaceBetween>
    </Container>
  );
}

interface ZonesTableProps {
  items: DomainSummary[];
  total: number;
  isFiltered: boolean;
  onClearFilter: () => void;
}

function ZonesTable({ items, total, isFiltered, onClearFilter }: ZonesTableProps) {
  const followLink = useFollowLink();
  return (
    <Table
      items={items}
      trackBy="name"
      variant="container"
      ariaLabels={{ tableLabel: 'DNS zones' }}
      header={
        <Header
          variant="h2"
          counter={`(${total})`}
          description={CREATE_ZONE_DESCRIPTION}
          actions={
            <Button variant="primary" href={lightsailPaths.createDomain} onFollow={followLink}>
              Create DNS zone
            </Button>
          }
        >
          DNS zones
        </Header>
      }
      columnDefinitions={[
        {
          id: 'name',
          header: 'Domain name',
          isRowHeader: true,
          cell: (domain) => (
            <RouterLink href={lightsailPaths.domain(domain.name)}>{domain.name}</RouterLink>
          ),
        },
        {
          id: 'records',
          header: 'DNS records',
          cell: (domain) => formatRecordCount(userRecords(domain).length),
        },
        { id: 'created', header: 'Created', cell: (domain) => formatDateTime(domain.createdAt) },
      ]}
      empty={
        isFiltered ? (
          <EmptyState
            title="No matches"
            description="No DNS zone matches the filter."
            action={<Button onClick={onClearFilter}>Clear filter</Button>}
          />
        ) : null
      }
    />
  );
}

/**
 * Domains & DNS: the captured "Create a DNS Zone" section while there are no zones, else the
 * zones with their record counts (built without a capture) under the home-style filter.
 */
export function DomainsPage() {
  const [filterText, setFilterText] = useState('');
  const domains = useDomains();
  const allDomains = domains.data ?? [];
  const visibleDomains = allDomains.filter((domain) =>
    matchesFilter(filterText, searchableTexts(domain)),
  );

  function renderContent() {
    if (domains.error) {
      return (
        <ResourceErrorAlert
          error={domains.error}
          resourceLabel="DNS zones"
          onRetry={() => void domains.refetch()}
        />
      );
    }
    if (domains.isPending) return <LoadingState text="Loading DNS zones" />;
    if (allDomains.length === 0) return <CreateZoneSection />;
    return (
      <ZonesTable
        items={visibleDomains}
        total={allDomains.length}
        isFiltered={filterText.trim() !== ''}
        onClearFilter={() => setFilterText('')}
      />
    );
  }

  return (
    <ContentLayout
      header={
        <HomeHeader
          filterText={filterText}
          onFilterChange={setFilterText}
          countText={matchCountText(visibleDomains.length)}
        />
      }
    >
      {renderContent()}
    </ContentLayout>
  );
}
