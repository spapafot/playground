import Button from '@cloudscape-design/components/button';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatListDate } from '../ec2-format';
import { ActionModal } from '../network-interfaces/ActionModal';
import { reservedInstancesApi } from './reserved-instances-api';
import { useMarketplaceListings, useReservedInstancesChange } from './reserved-instances-queries';
import { formatPrice } from './reserved-instances-rules';
import type { MarketplaceListing } from './reserved-instances-types';

function totalCount(listing: MarketplaceListing): number {
  return listing.availableCount + listing.soldCount + listing.cancelledCount + listing.pendingCount;
}

function currentPrice(listing: MarketplaceListing): string {
  const active = listing.priceSchedules.find((schedule) => schedule.active);
  return active ? formatPrice(active.price, null) : '-';
}

function CancelListingModal({
  listingId,
  onDismiss,
}: {
  listingId: string;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const cancel = useReservedInstancesChange(reservedInstancesApi.cancelListing);
  return (
    <ActionModal
      header="Cancel listing"
      confirmLabel="Cancel listing"
      dismissLabel="Close"
      loading={cancel.isPending}
      error={cancel.error}
      onDismiss={onDismiss}
      onConfirm={() =>
        cancel.mutate(listingId, {
          onSuccess: () => {
            notify({ type: 'success', content: 'Successfully cancelled the listing' });
            onDismiss();
          },
        })
      }
    >
      Take the listing out of the Reserved Instance Marketplace? You keep the Reserved Instances
      that were not sold, and can list them again.
    </ActionModal>
  );
}

/** The listings of one purchase in the Reserved Instance Marketplace. */
export function MarketplaceListingsTab({ reservedInstancesId }: { reservedInstancesId: string }) {
  const listings = useMarketplaceListings();
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const items = (listings.data ?? [])
    .filter((listing) => listing.reservedInstancesId === reservedInstancesId)
    .sort((a, b) => (b.createDate ?? '').localeCompare(a.createDate ?? ''));

  return (
    <>
      {listings.error && (
        <ResourceErrorAlert
          error={listings.error}
          resourceLabel="listings"
          onRetry={() => void listings.refetch()}
        />
      )}
      <Table
        variant="embedded"
        items={items}
        trackBy="listingId"
        loading={listings.isPending}
        loadingText="Loading listings"
        columnDefinitions={[
          {
            id: 'id',
            header: 'Listing ID',
            cell: (listing) => listing.listingId,
            isRowHeader: true,
          },
          {
            id: 'state',
            header: 'Listing state',
            cell: (listing) => <Ec2StateIndicator state={listing.status} />,
          },
          {
            id: 'created',
            header: 'Created',
            cell: (listing) => formatListDate(listing.createDate),
          },
          { id: 'price', header: 'Current upfront price', cell: currentPrice },
          { id: 'total', header: 'Total', cell: totalCount },
          { id: 'available', header: 'Available', cell: (listing) => listing.availableCount },
          { id: 'sold', header: 'Sold', cell: (listing) => listing.soldCount },
          {
            id: 'actions',
            header: 'Actions',
            minWidth: 140,
            cell: (listing) =>
              listing.status === 'active' ? (
                <Button
                  variant="inline-link"
                  ariaLabel={`Cancel listing ${listing.listingId}`}
                  onClick={() => setCancellingId(listing.listingId)}
                >
                  Cancel listing
                </Button>
              ) : (
                '-'
              ),
          },
        ]}
        empty={
          <EmptyState
            title="No listings"
            description="To sell these Reserved Instances, choose Actions, Sell Reserved Instances."
          />
        }
      />
      {cancellingId && (
        <CancelListingModal listingId={cancellingId} onDismiss={() => setCancellingId(null)} />
      )}
    </>
  );
}
