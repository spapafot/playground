import { randomUUID } from 'node:crypto';
import {
  CancelReservedInstancesListingCommand,
  CreateReservedInstancesListingCommand,
  DescribeReservedInstancesListingsCommand,
  type EC2Client,
  type ReservedInstancesListing,
} from '@aws-sdk/client-ec2';

const CURRENCY = 'USD';

export interface PriceSchedule {
  /** How many months of the term are left while this price holds. */
  term: number;
  /** The upfront price a buyer pays for one instance. */
  price: number;
}

export interface MarketplaceListing {
  listingId: string;
  reservedInstancesId: string;
  /** "active", "pending", "cancelled" or "closed". */
  status: string | null;
  createDate: string | null;
  updateDate: string | null;
  /** How many instances are in each state. */
  availableCount: number;
  soldCount: number;
  cancelledCount: number;
  pendingCount: number;
  priceSchedules: (PriceSchedule & { active: boolean })[];
}

export interface CreateListingInput {
  reservedInstancesId: string;
  instanceCount: number;
  priceSchedules: PriceSchedule[];
}

export function toMarketplaceListing(listing: ReservedInstancesListing): MarketplaceListing {
  const countOf = (state: string): number =>
    listing.InstanceCounts?.find((count) => count.State === state)?.InstanceCount ?? 0;
  return {
    listingId: listing.ReservedInstancesListingId ?? '',
    reservedInstancesId: listing.ReservedInstancesId ?? '',
    status: listing.Status ?? null,
    createDate: listing.CreateDate?.toISOString() ?? null,
    updateDate: listing.UpdateDate?.toISOString() ?? null,
    availableCount: countOf('available'),
    soldCount: countOf('sold'),
    cancelledCount: countOf('cancelled'),
    pendingCount: countOf('pending'),
    priceSchedules: (listing.PriceSchedules ?? []).map((schedule) => ({
      term: schedule.Term ?? 0,
      price: schedule.Price ?? 0,
      active: schedule.Active ?? false,
    })),
  };
}

export function createMarketplaceListingsService(getClient: () => EC2Client) {
  /** DescribeReservedInstancesListings has no paging. */
  async function listListings(): Promise<MarketplaceListing[]> {
    const response = await getClient().send(new DescribeReservedInstancesListingsCommand({}));
    return (response.ReservedInstancesListings ?? []).map(toMarketplaceListing);
  }

  async function createListing(input: CreateListingInput): Promise<{ listingId: string }> {
    const response = await getClient().send(
      new CreateReservedInstancesListingCommand({
        ReservedInstancesId: input.reservedInstancesId,
        InstanceCount: input.instanceCount,
        PriceSchedules: input.priceSchedules.map(({ term, price }) => ({
          Term: term,
          Price: price,
          CurrencyCode: CURRENCY,
        })),
        ClientToken: randomUUID(),
      }),
    );
    return {
      listingId: response.ReservedInstancesListings?.[0]?.ReservedInstancesListingId ?? '',
    };
  }

  async function cancelListing(listingId: string): Promise<void> {
    await getClient().send(
      new CancelReservedInstancesListingCommand({ ReservedInstancesListingId: listingId }),
    );
  }

  return { listListings, createListing, cancelListing };
}
