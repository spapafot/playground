import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { HomeHeader } from '../components/HomeHeader';
import { LandingCards } from '../components/LandingCards';
import { ResourceStateIndicator } from '../components/ResourceStateIndicator';
import { formatLocation, formatTag, matchesFilter } from '../lightsail-format';
import { lightsailPaths } from '../lightsail-paths';
import { useBucketBundles, useDisks, useRegion } from '../lightsail-queries';
import type { DiskSummary } from '../lightsail-types';
import {
  formatBucketAccess,
  formatBucketPlan,
  formatDiskSize,
  matchCountText,
} from './storage-format';
import { BucketStateIndicator } from './BucketStateIndicator';
import { useBuckets } from './storage-queries';
import type { BucketSummary } from './storage-types';

const LANDING_CARDS = [
  {
    title: 'Bucket',
    description:
      'A bucket is a cloud storage resource available in the Amazon Lightsail object storage service. Buckets are used to store objects, which consist of data and its descriptive metadata.',
    createText: 'Create bucket',
    createHref: lightsailPaths.createBucket,
  },
  {
    title: 'Disk',
    description:
      'Disks are storage volumes that you can mount as hard drives on your Lightsail instances. A disk persists independently from the life of the instance it is attached to.',
    createText: 'Create disk',
    createHref: lightsailPaths.createDisk,
  },
];

interface Resource {
  name: string;
  location: BucketSummary['location'];
  tags: BucketSummary['tags'];
}

function searchableTexts(resource: Resource, type: string, regionDisplayName: string): string[] {
  return [
    resource.name,
    type,
    resource.location.regionName,
    resource.location.availabilityZone,
    formatLocation(resource.location, regionDisplayName),
    ...resource.tags.map(formatTag),
  ];
}

interface SectionProps<Item> {
  items: Item[];
  total: number;
  isFiltered: boolean;
  onClearFilter: () => void;
  regionDisplayName: string;
}

function BucketsTable({
  items,
  total,
  isFiltered,
  onClearFilter,
  regionDisplayName,
}: SectionProps<BucketSummary>) {
  const bundles = useBucketBundles();
  const followLink = useFollowLink();
  return (
    <Table
      items={items}
      trackBy="name"
      variant="container"
      ariaLabels={{ tableLabel: 'Buckets' }}
      header={
        <Header
          variant="h2"
          counter={`(${total})`}
          actions={
            <Button variant="primary" href={lightsailPaths.createBucket} onFollow={followLink}>
              Create bucket
            </Button>
          }
        >
          Buckets
        </Header>
      }
      columnDefinitions={[
        {
          id: 'name',
          header: 'Name',
          isRowHeader: true,
          cell: (bucket) => (
            <RouterLink href={lightsailPaths.bucket(bucket.name)}>{bucket.name}</RouterLink>
          ),
        },
        {
          id: 'plan',
          header: 'Plan',
          cell: (bucket) =>
            formatBucketPlan(
              bundles.data?.find((bundle) => bundle.bundleId === bucket.bundleId),
              bucket.bundleId,
            ),
        },
        {
          id: 'location',
          header: 'Location',
          cell: (bucket) => formatLocation(bucket.location, regionDisplayName),
        },
        { id: 'access', header: 'Access', cell: (bucket) => formatBucketAccess(bucket) },
        {
          id: 'state',
          header: 'State',
          cell: (bucket) => <BucketStateIndicator state={bucket.state} />,
        },
      ]}
      empty={
        isFiltered ? (
          <EmptyState
            title="No matches"
            description="No bucket matches the filter."
            action={<Button onClick={onClearFilter}>Clear filter</Button>}
          />
        ) : (
          <EmptyState
            title="No buckets"
            description="Create a bucket to store objects."
            action={
              <Button href={lightsailPaths.createBucket} onFollow={followLink}>
                Create bucket
              </Button>
            }
          />
        )
      }
    />
  );
}

function DisksTable({
  items,
  total,
  isFiltered,
  onClearFilter,
  regionDisplayName,
}: SectionProps<DiskSummary>) {
  const followLink = useFollowLink();
  return (
    <Table
      items={items}
      trackBy="name"
      variant="container"
      ariaLabels={{ tableLabel: 'Disks' }}
      header={
        <Header
          variant="h2"
          counter={`(${total})`}
          actions={
            <Button variant="primary" href={lightsailPaths.createDisk} onFollow={followLink}>
              Create disk
            </Button>
          }
        >
          Disks
        </Header>
      }
      columnDefinitions={[
        {
          id: 'name',
          header: 'Name',
          isRowHeader: true,
          cell: (disk) => (
            <RouterLink href={lightsailPaths.disk(disk.name)}>{disk.name}</RouterLink>
          ),
        },
        { id: 'size', header: 'Size', cell: (disk) => formatDiskSize(disk.sizeInGb) },
        {
          id: 'location',
          header: 'Location',
          cell: (disk) => formatLocation(disk.location, regionDisplayName),
        },
        {
          id: 'attachedTo',
          header: 'Attached to',
          cell: (disk) =>
            disk.attachedTo ? (
              <RouterLink href={lightsailPaths.instance(disk.attachedTo)}>
                {disk.attachedTo}
              </RouterLink>
            ) : (
              EMPTY_VALUE
            ),
        },
        {
          id: 'state',
          header: 'State',
          cell: (disk) => <ResourceStateIndicator state={disk.state} />,
        },
      ]}
      empty={
        isFiltered ? (
          <EmptyState
            title="No matches"
            description="No disk matches the filter."
            action={<Button onClick={onClearFilter}>Clear filter</Button>}
          />
        ) : (
          <EmptyState
            title="No disks"
            description="Create a disk to add storage to an instance."
            action={
              <Button href={lightsailPaths.createDisk} onFollow={followLink}>
                Create disk
              </Button>
            }
          />
        )
      }
    />
  );
}

/**
 * The Storage page: the captured landing while there are no buckets and no disks, else a
 * buckets table and a disks table (built without a capture) under the home-style filter.
 */
export function StoragePage() {
  const [filterText, setFilterText] = useState('');
  const buckets = useBuckets();
  const disks = useDisks();
  const region = useRegion();
  const regionDisplayName = region.data?.displayName ?? region.data?.name ?? '';

  const allBuckets = buckets.data ?? [];
  const allDisks = disks.data ?? [];
  const visibleBuckets = allBuckets.filter((bucket) =>
    matchesFilter(filterText, searchableTexts(bucket, 'bucket', regionDisplayName)),
  );
  const visibleDisks = allDisks.filter((disk) =>
    matchesFilter(filterText, searchableTexts(disk, 'disk', regionDisplayName)),
  );
  const isFiltered = filterText.trim() !== '';

  function renderContent() {
    const failed = [buckets, disks].find((query) => query.error);
    if (failed?.error) {
      return (
        <ResourceErrorAlert
          error={failed.error}
          resourceLabel={failed === buckets ? 'buckets' : 'disks'}
          onRetry={() => void failed.refetch()}
        />
      );
    }
    if (buckets.isPending || disks.isPending) return <LoadingState text="Loading storage" />;
    if (allBuckets.length === 0 && allDisks.length === 0) {
      return (
        <LandingCards
          heading="Store your data"
          description="Storage resources allow you to increase the amount of data storage available to your Amazon Lightsail resources."
          cards={LANDING_CARDS}
        />
      );
    }
    const sectionProps = {
      isFiltered,
      onClearFilter: () => setFilterText(''),
      regionDisplayName,
    };
    return (
      <SpaceBetween size="l">
        <BucketsTable items={visibleBuckets} total={allBuckets.length} {...sectionProps} />
        <DisksTable items={visibleDisks} total={allDisks.length} {...sectionProps} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <HomeHeader
          filterText={filterText}
          onFilterChange={setFilterText}
          countText={matchCountText(visibleBuckets.length + visibleDisks.length)}
        />
      }
    >
      {renderContent()}
    </ContentLayout>
  );
}
