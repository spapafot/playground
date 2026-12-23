import {
  AcceptReservedInstancesExchangeQuoteCommand,
  DeleteQueuedReservedInstancesCommand,
  DescribeReservedInstancesCommand,
  type EC2Client,
  type Filter,
  GetReservedInstancesExchangeQuoteCommand,
  ModifyReservedInstancesCommand,
  type OfferingClassType,
  type OfferingTypeValues,
  paginateDescribeReservedInstancesOfferings,
  PurchaseReservedInstancesOfferingCommand,
  type RecurringCharge,
  type ReservationValue,
  type ReservedInstances,
  type ReservedInstancesOffering,
  type RIProductDescription,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../ec2-mappers.js';
import { ec2Error } from '../security-groups/network-security-helpers.js';

const HTTP_BAD_REQUEST = 400;
const ONE_YEAR_SECONDS = 31_536_000;
const OFFERINGS_PAGE_SIZE = 100;

export const REGION_SCOPE = 'Region';
export const ZONE_SCOPE = 'Availability Zone';
export type ReservedInstancesScope = typeof REGION_SCOPE | typeof ZONE_SCOPE;

interface ReservedInstancesTerms {
  instanceType: string | null;
  /** "Region" or "Availability Zone". */
  scope: string | null;
  /** Null for the whole Region. */
  availabilityZone: string | null;
  termSeconds: number | null;
  /** "standard" or "convertible". */
  offeringClass: string | null;
  /** "All Upfront", "Partial Upfront" or "No Upfront". */
  offeringType: string | null;
  /** The upfront price of one instance. */
  fixedPrice: number;
  /** What an instance costs per hour, whether it runs or not. */
  hourlyPrice: number;
  currencyCode: string | null;
  /** The product description, for example "Linux/UNIX". */
  platform: string | null;
  tenancy: string | null;
}

export interface ReservedInstancesSummary extends ReservedInstancesTerms {
  reservedInstancesId: string;
  /** The "Name" tag, or null. */
  name: string | null;
  instanceCount: number;
  /** "payment-pending", "active", "retired", "queued" or "queued-deleted". */
  state: string | null;
  start: string | null;
  end: string | null;
  tags: Ec2Tag[];
}

export interface ReservedInstancesOfferingSummary extends ReservedInstancesTerms {
  offeringId: string;
}

export interface FindOfferingsInput {
  instanceType: string;
  platform: string;
  offeringClass?: OfferingClassType;
  offeringType?: OfferingTypeValues;
  termSeconds?: number;
  scope: ReservedInstancesScope;
  /** Only with the zonal scope; every zone when left out. */
  availabilityZone?: string;
}

export interface PurchaseInput {
  offeringId: string;
  instanceCount: number;
  /** ISO time to queue the purchase for; now when left out. */
  purchaseTime?: string;
}

export interface TargetConfiguration {
  scope: ReservedInstancesScope;
  availabilityZone?: string;
  instanceCount: number;
}

export interface ReservationWorth {
  hourlyPrice: string | null;
  remainingUpfrontValue: string | null;
  remainingTotalValue: string | null;
}

export interface ExchangeQuote {
  isValidExchange: boolean;
  /** Why the exchange cannot be made, or null. */
  validationFailureReason: string | null;
  paymentDue: string | null;
  currencyCode: string | null;
  /** How many Reserved Instances the exchange gives. */
  instanceCount: number;
  expiresAt: string | null;
  currentValue: ReservationWorth;
  newValue: ReservationWorth;
}

function hourlyPrice(
  usagePrice: number | undefined,
  recurringCharges: readonly RecurringCharge[] | undefined,
): number {
  const recurring = (recurringCharges ?? []).filter((charge) => charge.Frequency === 'Hourly');
  return recurring.reduce((sum, charge) => sum + (charge.Amount ?? 0), usagePrice ?? 0);
}

function toTerms(source: ReservedInstances | ReservedInstancesOffering): ReservedInstancesTerms {
  return {
    instanceType: source.InstanceType ?? null,
    scope: source.Scope ?? null,
    availabilityZone: source.AvailabilityZone || null,
    termSeconds: source.Duration ?? null,
    offeringClass: source.OfferingClass ?? null,
    offeringType: source.OfferingType ?? null,
    fixedPrice: source.FixedPrice ?? 0,
    hourlyPrice: hourlyPrice(source.UsagePrice, source.RecurringCharges),
    currencyCode: source.CurrencyCode ?? null,
    platform: source.ProductDescription ?? null,
    tenancy: source.InstanceTenancy ?? null,
  };
}

export function toReservedInstancesSummary(reserved: ReservedInstances): ReservedInstancesSummary {
  return {
    reservedInstancesId: reserved.ReservedInstancesId ?? '',
    name: nameFromTags(reserved.Tags),
    ...toTerms(reserved),
    instanceCount: reserved.InstanceCount ?? 0,
    state: reserved.State ?? null,
    start: reserved.Start?.toISOString() ?? null,
    end: reserved.End?.toISOString() ?? null,
    tags: toTags(reserved.Tags),
  };
}

function toReservationWorth(value: ReservationValue | undefined): ReservationWorth {
  return {
    hourlyPrice: value?.HourlyPrice ?? null,
    remainingUpfrontValue: value?.RemainingUpfrontValue ?? null,
    remainingTotalValue: value?.RemainingTotalValue ?? null,
  };
}

export function createReservedInstancesService(getClient: () => EC2Client) {
  /** DescribeReservedInstances has no paging: it always returns every purchase. */
  async function listReservedInstances(ids?: string[]): Promise<ReservedInstancesSummary[]> {
    const response = await getClient().send(
      new DescribeReservedInstancesCommand({ ReservedInstancesIds: ids }),
    );
    return (response.ReservedInstances ?? []).map(toReservedInstancesSummary);
  }

  async function getReservedInstances(id: string): Promise<ReservedInstancesSummary> {
    const [reserved] = await listReservedInstances([id]);
    if (reserved) return reserved;
    throw ec2Error(
      'InvalidReservedInstancesID.NotFound',
      `The Reserved Instances ID '${id}' does not exist`,
      HTTP_BAD_REQUEST,
    );
  }

  async function findOfferings(
    input: FindOfferingsInput,
  ): Promise<ReservedInstancesOfferingSummary[]> {
    const filters: Filter[] = [{ Name: 'scope', Values: [input.scope] }];
    const offerings: ReservedInstancesOfferingSummary[] = [];
    const pages = paginateDescribeReservedInstancesOfferings(
      { client: getClient() },
      {
        InstanceType: input.instanceType as ReservedInstancesOffering['InstanceType'],
        ProductDescription: input.platform as RIProductDescription,
        OfferingClass: input.offeringClass,
        OfferingType: input.offeringType,
        MinDuration: input.termSeconds,
        MaxDuration: input.termSeconds,
        AvailabilityZone: input.scope === ZONE_SCOPE ? input.availabilityZone : undefined,
        IncludeMarketplace: false,
        Filters: filters,
        MaxResults: OFFERINGS_PAGE_SIZE,
      },
    );
    for await (const page of pages) {
      for (const offering of page.ReservedInstancesOfferings ?? []) {
        offerings.push({
          offeringId: offering.ReservedInstancesOfferingId ?? '',
          ...toTerms(offering),
        });
      }
    }
    return offerings;
  }

  /**
   * The instance types that have offerings. One kind of offering is enough to find them: every
   * type that is sold is sold with it.
   */
  async function listOfferedInstanceTypes(): Promise<string[]> {
    const types = new Set<string>();
    const pages = paginateDescribeReservedInstancesOfferings(
      { client: getClient() },
      {
        ProductDescription: 'Linux/UNIX',
        OfferingClass: 'standard',
        OfferingType: 'No Upfront',
        MinDuration: ONE_YEAR_SECONDS,
        MaxDuration: ONE_YEAR_SECONDS,
        IncludeMarketplace: false,
        Filters: [{ Name: 'scope', Values: [REGION_SCOPE] }],
        MaxResults: OFFERINGS_PAGE_SIZE,
      },
    );
    for await (const page of pages) {
      for (const offering of page.ReservedInstancesOfferings ?? []) {
        if (offering.InstanceType) types.add(offering.InstanceType);
      }
    }
    return [...types].sort((a, b) => a.localeCompare(b));
  }

  async function purchaseOffering(input: PurchaseInput): Promise<{ reservedInstancesId: string }> {
    const response = await getClient().send(
      new PurchaseReservedInstancesOfferingCommand({
        ReservedInstancesOfferingId: input.offeringId,
        InstanceCount: input.instanceCount,
        PurchaseTime: input.purchaseTime ? new Date(input.purchaseTime) : undefined,
      }),
    );
    return { reservedInstancesId: response.ReservedInstancesId ?? '' };
  }

  /** Queues a purchase of the same offering for the moment the current one expires. */
  async function renewReservedInstances(id: string): Promise<{ reservedInstancesId: string }> {
    const reserved = await getReservedInstances(id);
    const [offering] = await findOfferings({
      instanceType: reserved.instanceType ?? '',
      platform: reserved.platform ?? '',
      offeringClass: (reserved.offeringClass ?? undefined) as OfferingClassType | undefined,
      offeringType: (reserved.offeringType ?? undefined) as OfferingTypeValues | undefined,
      termSeconds: reserved.termSeconds ?? undefined,
      scope: REGION_SCOPE,
    });
    if (!offering || reserved.scope !== REGION_SCOPE || !reserved.end) {
      throw ec2Error(
        'InvalidReservedInstancesID',
        'Only regional Reserved Instances with an offering of the same configuration can be renewed.',
        HTTP_BAD_REQUEST,
      );
    }
    return purchaseOffering({
      offeringId: offering.offeringId,
      instanceCount: reserved.instanceCount,
      purchaseTime: reserved.end,
    });
  }

  /** EC2 retires the given purchases and makes new ones with the target configurations. */
  async function modifyReservedInstances(
    ids: string[],
    targets: TargetConfiguration[],
  ): Promise<{ modificationId: string }> {
    const response = await getClient().send(
      new ModifyReservedInstancesCommand({
        ReservedInstancesIds: ids,
        TargetConfigurations: targets.map((target) => ({
          Scope: target.scope,
          AvailabilityZone: target.scope === ZONE_SCOPE ? target.availabilityZone : undefined,
          InstanceCount: target.instanceCount,
        })),
      }),
    );
    return { modificationId: response.ReservedInstancesModificationId ?? '' };
  }

  async function quoteExchange(ids: string[], offeringId: string): Promise<ExchangeQuote> {
    const response = await getClient().send(
      new GetReservedInstancesExchangeQuoteCommand({
        ReservedInstanceIds: ids,
        TargetConfigurations: [{ OfferingId: offeringId }],
      }),
    );
    return {
      isValidExchange: response.IsValidExchange ?? false,
      validationFailureReason: response.ValidationFailureReason ?? null,
      paymentDue: response.PaymentDue ?? null,
      currencyCode: response.CurrencyCode ?? null,
      instanceCount: (response.TargetConfigurationValueSet ?? []).reduce(
        (sum, value) => sum + (value.TargetConfiguration?.InstanceCount ?? 0),
        0,
      ),
      expiresAt: response.OutputReservedInstancesWillExpireAt?.toISOString() ?? null,
      currentValue: toReservationWorth(response.ReservedInstanceValueRollup),
      newValue: toReservationWorth(response.TargetConfigurationValueRollup),
    };
  }

  async function exchangeReservedInstances(
    ids: string[],
    offeringId: string,
  ): Promise<{ exchangeId: string }> {
    const response = await getClient().send(
      new AcceptReservedInstancesExchangeQuoteCommand({
        ReservedInstanceIds: ids,
        TargetConfigurations: [{ OfferingId: offeringId }],
      }),
    );
    return { exchangeId: response.ExchangeId ?? '' };
  }

  async function deleteQueuedPurchase(id: string): Promise<void> {
    const response = await getClient().send(
      new DeleteQueuedReservedInstancesCommand({ ReservedInstancesIds: [id] }),
    );
    const [failure] = response.FailedQueuedPurchaseDeletions ?? [];
    if (!failure) return;
    throw ec2Error(
      failure.Error?.Code ?? 'InvalidReservedInstancesID',
      failure.Error?.Message ?? `The queued purchase '${id}' could not be deleted`,
      HTTP_BAD_REQUEST,
    );
  }

  return {
    listReservedInstances,
    findOfferings,
    listOfferedInstanceTypes,
    purchaseOffering,
    renewReservedInstances,
    modifyReservedInstances,
    quoteExchange,
    exchangeReservedInstances,
    deleteQueuedPurchase,
  };
}
