import {
  type CapacityBlockOffering,
  type CapacityReservationInstancePlatform,
  CreateTagsCommand,
  type EC2Client,
  paginateDescribeCapacityBlockOfferings,
  PurchaseCapacityBlockCommand,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, toIsoTime } from '../ec2-mappers.js';
import { afterFinalStep } from '../../shared/reported-rollback.js';
import { toTagSpecifications } from '../security-groups/network-security-helpers.js';

/** The console lists up to 10 offerings, the earliest first. */
const MAX_OFFERINGS = 10;

export interface CapacityBlockOfferingSummary {
  offeringId: string;
  instanceType: string | null;
  availabilityZone: string | null;
  instanceCount: number;
  durationHours: number;
  startDate: string | null;
  endDate: string | null;
  upfrontFee: string | null;
  currencyCode: string | null;
}

export interface CapacityBlockSearch {
  instanceType: string;
  instanceCount: number;
  durationHours: number;
  earliestStartDate?: string;
  latestEndDate?: string;
}

export interface PurchaseCapacityBlockInput {
  offeringId: string;
  platform: CapacityReservationInstancePlatform;
  tags: Ec2Tag[];
}

export function toOfferingSummary(offering: CapacityBlockOffering): CapacityBlockOfferingSummary {
  return {
    offeringId: offering.CapacityBlockOfferingId ?? '',
    instanceType: offering.InstanceType ?? null,
    availabilityZone: offering.AvailabilityZone ?? null,
    instanceCount: offering.InstanceCount ?? 0,
    durationHours: offering.CapacityBlockDurationHours ?? 0,
    startDate: toIsoTime(offering.StartDate),
    endDate: toIsoTime(offering.EndDate),
    upfrontFee: offering.UpfrontFee ?? null,
    currencyCode: offering.CurrencyCode ?? null,
  };
}

export function createCapacityBlocksService(getClient: () => EC2Client) {
  async function findOfferings(
    search: CapacityBlockSearch,
  ): Promise<CapacityBlockOfferingSummary[]> {
    const offerings: CapacityBlockOfferingSummary[] = [];
    const pages = paginateDescribeCapacityBlockOfferings(
      { client: getClient() },
      {
        InstanceType: search.instanceType,
        InstanceCount: search.instanceCount,
        CapacityDurationHours: search.durationHours,
        StartDateRange: search.earliestStartDate ? new Date(search.earliestStartDate) : undefined,
        EndDateRange: search.latestEndDate ? new Date(search.latestEndDate) : undefined,
      },
    );
    for await (const page of pages) {
      offerings.push(...(page.CapacityBlockOfferings ?? []).map(toOfferingSummary));
    }
    return offerings
      .sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''))
      .slice(0, MAX_OFFERINGS);
  }

  /**
   * Buys the offering, which cannot be undone. EC2 puts the tags of the request on the Capacity
   * Block only, so the reservation that Playground lists is tagged after it.
   */
  async function purchaseCapacityBlock(
    input: PurchaseCapacityBlockInput,
  ): Promise<{ capacityReservationId: string }> {
    const client = getClient();
    const response = await client.send(
      new PurchaseCapacityBlockCommand({
        CapacityBlockOfferingId: input.offeringId,
        InstancePlatform: input.platform,
        TagSpecifications: toTagSpecifications('capacity-block', input.tags),
      }),
    );
    const capacityReservationId = response.CapacityReservation?.CapacityReservationId ?? '';
    if (input.tags.length > 0) {
      await afterFinalStep(
        `The Capacity Block was purchased as ${capacityReservationId}, but its tags were not saved.`,
        () =>
          client.send(
            new CreateTagsCommand({
              Resources: [capacityReservationId],
              Tags: input.tags.map((tag) => ({ Key: tag.key, Value: tag.value })),
            }),
          ),
      );
    }
    return { capacityReservationId };
  }

  return { findOfferings, purchaseCapacityBlock };
}
