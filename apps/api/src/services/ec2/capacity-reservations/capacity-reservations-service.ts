import {
  CancelCapacityReservationCommand,
  type CapacityReservation,
  type CapacityReservationInstancePlatform,
  type CapacityReservationTenancy,
  CreateCapacityReservationBySplittingCommand,
  CreateCapacityReservationCancellationQuoteCommand,
  CreateCapacityReservationCommand,
  CreateInterruptibleCapacityReservationAllocationCommand,
  type EC2Client,
  type InstanceMatchCriteria,
  ModifyCapacityReservationCommand,
  MoveCapacityReservationInstancesCommand,
  paginateDescribeCapacityReservations,
  paginateDescribeInstances,
  UpdateInterruptibleCapacityReservationAllocationCommand,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toIsoTime, toTags } from '../ec2-mappers.js';
import { ec2Error, toTagSpecifications } from '../security-groups/network-security-helpers.js';

const NOT_FOUND_STATUS = 400;
const SECONDS_PER_DAY = 86_400;
/** The one way to end a commitment early: capacity goes away, the charges stay. */
const CANCELLATION_CHARGES = 'commitment-wind-down';
/** A terminated instance keeps its reservation ID for a while, but uses no capacity. */
const TERMINATED = 'terminated';
/** An allocation in one of these states is gone, so the next one is created anew. */
const ENDED_ALLOCATION_STATES = new Set(['canceled', 'failed']);

/** Capacity lent to a second, interruptible reservation until the owner takes it back. */
export interface InterruptibleAllocation {
  capacityReservationId: string | null;
  instanceCount: number;
  targetInstanceCount: number;
  status: string | null;
}

export interface CapacityReservationSummary {
  capacityReservationId: string;
  name: string | null;
  arn: string | null;
  instanceType: string | null;
  platform: string | null;
  availabilityZone: string | null;
  availabilityZoneId: string | null;
  tenancy: string | null;
  totalInstanceCount: number;
  availableInstanceCount: number;
  state: string | null;
  /** "open" takes any matching instance, "targeted" only those that name the reservation. */
  instanceMatchCriteria: string | null;
  startDate: string | null;
  /** "unlimited" ends when it is cancelled. */
  endDateType: string | null;
  endDate: string | null;
  createDate: string | null;
  /** "default" or "capacity-block". */
  reservationType: string | null;
  capacityBlockId: string | null;
  /** Set for the reservations of a Capacity Reservation Fleet. */
  fleetId: string | null;
  ownerId: string | null;
  /** Future-dated reservations only. */
  commitment: { instanceCount: number | null; endDate: string | null } | null;
  /** The part of this reservation that is interruptible now, or null. */
  interruptibleAllocation: InterruptibleAllocation | null;
  /** Set for an interruptible reservation: the one that lends the capacity. */
  sourceCapacityReservationId: string | null;
  tags: Ec2Tag[];
}

export interface ReservationInstance {
  instanceId: string;
  name: string | null;
  state: string | null;
  launchTime: string | null;
}

export interface CapacityReservationDetail extends CapacityReservationSummary {
  instances: ReservationInstance[];
}

export interface CreateCapacityReservationInput {
  instanceType: string;
  platform: CapacityReservationInstancePlatform;
  availabilityZone: string;
  tenancy: CapacityReservationTenancy;
  instanceCount: number;
  instanceMatchCriteria: InstanceMatchCriteria;
  /** Left out: the reservation starts at once. */
  startDate?: string;
  /** Required with a start date. */
  commitmentDays?: number;
  /** Left out: the reservation ends when it is cancelled. */
  endDate?: string;
  tags: Ec2Tag[];
}

export interface ModifyCapacityReservationInput {
  instanceCount?: number;
  /** null removes the end date. */
  endDate?: string | null;
  instanceMatchCriteria?: InstanceMatchCriteria;
}

/** What cancelling inside the commitment costs; valid until expirationTime. */
export interface CancellationQuote {
  quoteId: string;
  expirationTime: string | null;
  committedInstanceCount: number | null;
  chargeHours: number | null;
  chargeEndDate: string | null;
}

function toInterruptibleAllocation(
  reservation: CapacityReservation,
): InterruptibleAllocation | null {
  const allocation = reservation.InterruptibleCapacityAllocation;
  if (!allocation || ENDED_ALLOCATION_STATES.has(allocation.Status ?? '')) return null;
  return {
    capacityReservationId: allocation.InterruptibleCapacityReservationId ?? null,
    instanceCount: allocation.InstanceCount ?? 0,
    targetInstanceCount: allocation.TargetInstanceCount ?? 0,
    status: allocation.Status ?? null,
  };
}

export function toCapacityReservationSummary(
  reservation: CapacityReservation,
): CapacityReservationSummary {
  return {
    capacityReservationId: reservation.CapacityReservationId ?? '',
    name: nameFromTags(reservation.Tags),
    arn: reservation.CapacityReservationArn ?? null,
    instanceType: reservation.InstanceType ?? null,
    platform: reservation.InstancePlatform ?? null,
    availabilityZone: reservation.AvailabilityZone ?? null,
    availabilityZoneId: reservation.AvailabilityZoneId ?? null,
    tenancy: reservation.Tenancy ?? null,
    totalInstanceCount: reservation.TotalInstanceCount ?? 0,
    availableInstanceCount: reservation.AvailableInstanceCount ?? 0,
    state: reservation.State ?? null,
    instanceMatchCriteria: reservation.InstanceMatchCriteria ?? null,
    startDate: toIsoTime(reservation.StartDate),
    endDateType: reservation.EndDateType ?? null,
    endDate: toIsoTime(reservation.EndDate),
    createDate: toIsoTime(reservation.CreateDate),
    reservationType: reservation.ReservationType ?? null,
    capacityBlockId: reservation.CapacityBlockId ?? null,
    fleetId: reservation.CapacityReservationFleetId ?? null,
    ownerId: reservation.OwnerId ?? null,
    commitment: reservation.CommitmentInfo
      ? {
          instanceCount: reservation.CommitmentInfo.CommittedInstanceCount ?? null,
          endDate: toIsoTime(reservation.CommitmentInfo.CommitmentEndDate),
        }
      : null,
    interruptibleAllocation: toInterruptibleAllocation(reservation),
    sourceCapacityReservationId: reservation.InterruptionInfo?.SourceCapacityReservationId ?? null,
    tags: toTags(reservation.Tags),
  };
}

/** The end of a reservation as both EndDateType and EndDate, which EC2 wants together. */
function toEndDate(endDate: string | null | undefined) {
  return endDate
    ? { EndDateType: 'limited' as const, EndDate: new Date(endDate) }
    : { EndDateType: 'unlimited' as const };
}

export function createCapacityReservationsService(getClient: () => EC2Client) {
  async function describe(capacityReservationIds?: string[]): Promise<CapacityReservation[]> {
    const reservations: CapacityReservation[] = [];
    const pages = paginateDescribeCapacityReservations(
      { client: getClient() },
      { CapacityReservationIds: capacityReservationIds },
    );
    for await (const page of pages) reservations.push(...(page.CapacityReservations ?? []));
    return reservations;
  }

  async function listInstances(capacityReservationId: string): Promise<ReservationInstance[]> {
    const instances: ReservationInstance[] = [];
    const pages = paginateDescribeInstances(
      { client: getClient() },
      { Filters: [{ Name: 'capacity-reservation-id', Values: [capacityReservationId] }] },
    );
    for await (const page of pages) {
      for (const instance of (page.Reservations ?? []).flatMap((item) => item.Instances ?? [])) {
        if (instance.State?.Name === TERMINATED) continue;
        instances.push({
          instanceId: instance.InstanceId ?? '',
          name: nameFromTags(instance.Tags),
          state: instance.State?.Name ?? null,
          launchTime: toIsoTime(instance.LaunchTime),
        });
      }
    }
    return instances;
  }

  async function listCapacityReservations(): Promise<CapacityReservationSummary[]> {
    return (await describe()).map(toCapacityReservationSummary);
  }

  async function getCapacityReservation(
    capacityReservationId: string,
  ): Promise<CapacityReservationDetail> {
    const [[reservation], instances] = await Promise.all([
      describe([capacityReservationId]),
      listInstances(capacityReservationId),
    ]);
    if (!reservation) {
      throw ec2Error(
        'InvalidCapacityReservationId.NotFound',
        `The Capacity Reservation ${capacityReservationId} does not exist`,
        NOT_FOUND_STATUS,
      );
    }
    return { ...toCapacityReservationSummary(reservation), instances };
  }

  async function createCapacityReservation(
    input: CreateCapacityReservationInput,
  ): Promise<{ capacityReservationId: string }> {
    const response = await getClient().send(
      new CreateCapacityReservationCommand({
        InstanceType: input.instanceType,
        InstancePlatform: input.platform,
        AvailabilityZone: input.availabilityZone,
        Tenancy: input.tenancy,
        InstanceCount: input.instanceCount,
        InstanceMatchCriteria: input.instanceMatchCriteria,
        ...toEndDate(input.endDate),
        ...(input.startDate && {
          StartDate: new Date(input.startDate),
          CommitmentDuration: (input.commitmentDays ?? 0) * SECONDS_PER_DAY,
          DeliveryPreference: 'incremental' as const,
        }),
        TagSpecifications: toTagSpecifications('capacity-reservation', input.tags),
      }),
    );
    return {
      capacityReservationId: response.CapacityReservation?.CapacityReservationId ?? '',
    };
  }

  async function modifyCapacityReservation(
    capacityReservationId: string,
    input: ModifyCapacityReservationInput,
  ): Promise<void> {
    await getClient().send(
      new ModifyCapacityReservationCommand({
        CapacityReservationId: capacityReservationId,
        InstanceCount: input.instanceCount,
        InstanceMatchCriteria: input.instanceMatchCriteria,
        ...(input.endDate !== undefined && toEndDate(input.endDate)),
      }),
    );
  }

  /** Takes free capacity out into a new reservation with the same settings. */
  async function splitCapacityReservation(
    capacityReservationId: string,
    input: { instanceCount: number; tags: Ec2Tag[] },
  ): Promise<{ capacityReservationId: string }> {
    const response = await getClient().send(
      new CreateCapacityReservationBySplittingCommand({
        SourceCapacityReservationId: capacityReservationId,
        InstanceCount: input.instanceCount,
        TagSpecifications: toTagSpecifications('capacity-reservation', input.tags),
      }),
    );
    return {
      capacityReservationId: response.DestinationCapacityReservation?.CapacityReservationId ?? '',
    };
  }

  async function moveCapacity(
    capacityReservationId: string,
    input: { destinationId: string; instanceCount: number },
  ): Promise<void> {
    await getClient().send(
      new MoveCapacityReservationInstancesCommand({
        SourceCapacityReservationId: capacityReservationId,
        DestinationCapacityReservationId: input.destinationId,
        InstanceCount: input.instanceCount,
      }),
    );
  }

  /** Lends capacity to an interruptible reservation; 0 takes all of it back. */
  async function setInterruptibleCapacity(
    capacityReservationId: string,
    instanceCount: number,
  ): Promise<void> {
    const [reservation] = await describe([capacityReservationId]);
    if (reservation && toInterruptibleAllocation(reservation)) {
      await getClient().send(
        new UpdateInterruptibleCapacityReservationAllocationCommand({
          CapacityReservationId: capacityReservationId,
          TargetInstanceCount: instanceCount,
        }),
      );
      return;
    }
    await getClient().send(
      new CreateInterruptibleCapacityReservationAllocationCommand({
        CapacityReservationId: capacityReservationId,
        InstanceCount: instanceCount,
      }),
    );
  }

  async function createCancellationQuote(
    capacityReservationId: string,
  ): Promise<CancellationQuote> {
    const response = await getClient().send(
      new CreateCapacityReservationCancellationQuoteCommand({
        CapacityReservationId: capacityReservationId,
      }),
    );
    const quote = response.CapacityReservationCancellationQuote;
    const terms = quote?.CancellationTerms?.find(
      (term) => term.CancellationType === CANCELLATION_CHARGES,
    );
    return {
      quoteId: quote?.CapacityReservationCancellationQuoteId ?? '',
      expirationTime: toIsoTime(quote?.ExpirationTime),
      committedInstanceCount: terms?.CommittedInstanceCount ?? null,
      chargeHours: terms?.ChargeCommitmentDurationHours ?? null,
      chargeEndDate: toIsoTime(terms?.ChargeEndDate),
    };
  }

  /** Inside a commitment EC2 cancels only with a quote, whose charges are accepted with it. */
  async function cancelCapacityReservation(
    capacityReservationId: string,
    quoteId?: string,
  ): Promise<void> {
    await getClient().send(
      new CancelCapacityReservationCommand({
        CapacityReservationId: capacityReservationId,
        ...(quoteId && { QuoteId: quoteId, ApplyCancellationCharges: CANCELLATION_CHARGES }),
      }),
    );
  }

  return {
    listCapacityReservations,
    getCapacityReservation,
    createCapacityReservation,
    modifyCapacityReservation,
    splitCapacityReservation,
    moveCapacity,
    setInterruptibleCapacity,
    createCancellationQuote,
    cancelCapacityReservation,
  };
}
