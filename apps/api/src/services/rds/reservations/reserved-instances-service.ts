import {
  DescribeReservedDBInstancesCommand,
  paginateDescribeReservedDBInstances,
  paginateDescribeReservedDBInstancesOfferings,
  PurchaseReservedDBInstancesOfferingCommand,
  type ReservedDBInstance,
  type ReservedDBInstancesOffering,
} from '@aws-sdk/client-rds';
import type { RdsContext } from '../rds-context.js';
import { type TagDto, toIsoString } from '../shared/rds-dtos.js';

const MAX_RECORDS = 100;
const HOURLY = 'Hourly';

/** What an offering and a reservation bought from it have in common. */
interface ReservedTermsDto {
  /** The engine and license, for example "postgresql" or "oracle-se2(li)". */
  productDescription: string;
  instanceClass: string;
  multiAZ: boolean;
  durationSeconds: number;
  /** "No Upfront", "Partial Upfront" or "All Upfront". */
  offeringType: string;
  /** Per DB instance for an offering, for the whole purchase for a reservation. */
  fixedPrice: number;
  hourlyPrice: number;
  currencyCode: string | null;
}

export interface ReservedOfferingDto extends ReservedTermsDto {
  offeringId: string;
}

export interface ReservedInstanceDto extends ReservedTermsDto {
  reservedInstanceId: string;
  arn: string | null;
  offeringId: string | null;
  leaseId: string | null;
  /** payment-pending, active, payment-failed or retired. */
  state: string;
  instanceCount: number;
  startTime: string | null;
}

export interface PurchaseReservedInstanceInput {
  offeringId: string;
  /** RDS generates one without it. */
  reservedInstanceId?: string;
  instanceCount: number;
  tags: TagDto[];
}

function toTermsDto(source: ReservedDBInstancesOffering | ReservedDBInstance): ReservedTermsDto {
  const hourlyCharge = source.RecurringCharges?.find(
    (charge) => charge.RecurringChargeFrequency === HOURLY,
  );
  return {
    productDescription: source.ProductDescription ?? '',
    instanceClass: source.DBInstanceClass ?? '',
    multiAZ: source.MultiAZ ?? false,
    durationSeconds: source.Duration ?? 0,
    offeringType: source.OfferingType ?? '',
    fixedPrice: source.FixedPrice ?? 0,
    hourlyPrice: (source.UsagePrice ?? 0) + (hourlyCharge?.RecurringChargeAmount ?? 0),
    currencyCode: source.CurrencyCode ?? null,
  };
}

export function toReservedOfferingDto(offering: ReservedDBInstancesOffering): ReservedOfferingDto {
  return { offeringId: offering.ReservedDBInstancesOfferingId ?? '', ...toTermsDto(offering) };
}

export function toReservedInstanceDto(reservation: ReservedDBInstance): ReservedInstanceDto {
  return {
    reservedInstanceId: reservation.ReservedDBInstanceId ?? '',
    arn: reservation.ReservedDBInstanceArn ?? null,
    offeringId: reservation.ReservedDBInstancesOfferingId ?? null,
    leaseId: reservation.LeaseId ?? null,
    state: reservation.State ?? '',
    instanceCount: reservation.DBInstanceCount ?? 0,
    startTime: toIsoString(reservation.StartTime),
    ...toTermsDto(reservation),
  };
}

export async function listReservedInstances(context: RdsContext): Promise<ReservedInstanceDto[]> {
  const reservations: ReservedInstanceDto[] = [];
  const pages = paginateDescribeReservedDBInstances(
    { client: context.rds() },
    { MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    reservations.push(...(page.ReservedDBInstances ?? []).map(toReservedInstanceDto));
  }
  return reservations;
}

/** Throws ReservedDBInstanceNotFoundFault (404) for a missing reservation. */
export async function getReservedInstance(
  context: RdsContext,
  id: string,
): Promise<ReservedInstanceDto> {
  const result = await context
    .rds()
    .send(new DescribeReservedDBInstancesCommand({ ReservedDBInstanceId: id }));
  const [reservation] = result.ReservedDBInstances ?? [];
  if (!reservation) {
    throw Object.assign(new Error(`ReservedDBInstance ${id} not found.`), {
      name: 'ReservedDBInstanceNotFoundFault',
      $metadata: { httpStatusCode: 404 },
    });
  }
  return toReservedInstanceDto(reservation);
}

async function listOfferings(
  context: RdsContext,
  productDescription?: string,
): Promise<ReservedDBInstancesOffering[]> {
  const offerings: ReservedDBInstancesOffering[] = [];
  const pages = paginateDescribeReservedDBInstancesOfferings(
    { client: context.rds() },
    { ProductDescription: productDescription, MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) offerings.push(...(page.ReservedDBInstancesOfferings ?? []));
  return offerings;
}

/** The products that have offerings, sorted by name. */
export async function listReservedProducts(context: RdsContext): Promise<string[]> {
  const offerings = await listOfferings(context);
  return [...new Set(offerings.map((offering) => offering.ProductDescription ?? ''))]
    .filter(Boolean)
    .sort();
}

/** Every offering of one product. */
export async function listReservedOfferings(
  context: RdsContext,
  productDescription: string,
): Promise<ReservedOfferingDto[]> {
  const offerings = await listOfferings(context, productDescription);
  // The emulator matches part of the name: "postgresql" also answers "aurora-postgresql"
  return offerings
    .filter((offering) => offering.ProductDescription === productDescription)
    .map(toReservedOfferingDto);
}

export async function purchaseReservedInstance(
  context: RdsContext,
  input: PurchaseReservedInstanceInput,
): Promise<ReservedInstanceDto> {
  const result = await context.rds().send(
    new PurchaseReservedDBInstancesOfferingCommand({
      ReservedDBInstancesOfferingId: input.offeringId,
      ReservedDBInstanceId: input.reservedInstanceId,
      DBInstanceCount: input.instanceCount,
      Tags: input.tags.map(({ key, value }) => ({ Key: key, Value: value })),
    }),
  );
  return toReservedInstanceDto(result.ReservedDBInstance ?? {});
}
