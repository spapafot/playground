import {
  CancelDBCapacityReservationCommand,
  CreateDBCapacityReservationCommand,
  type DBCapacityReservation,
  DescribeDBCapacityReservationsCommand,
  ModifyDBCapacityReservationCommand,
  paginateDescribeDBCapacityReservations,
} from '@aws-sdk/client-rds';
import type { RdsContext } from '../rds-context.js';
import { type TagDto, toIsoString, toTagDtos } from '../shared/rds-dtos.js';

const MAX_RECORDS = 100;

export interface ZoneCapacityDto {
  availabilityZone: string;
  availableCapacity: number;
}

export interface CapacityReservationDto {
  id: string;
  name: string;
  arn: string | null;
  /** active, pending, scheduled, assessing, delayed, cancelled, expired or failed. */
  state: string;
  engine: string;
  instanceClass: string;
  licenseModel: string | null;
  /** The reserved DB instances in each Availability Zone. */
  capacityPerZone: number;
  zones: ZoneCapacityDto[];
  createdTime: string | null;
  startDate: string | null;
  /** null: the reservation stays until it is cancelled. */
  endDate: string | null;
  commitmentEndDate: string | null;
  tags: TagDto[];
}

export interface CreateCapacityReservationInput {
  name: string;
  engine: string;
  instanceClass: string;
  capacityPerZone: number;
  availabilityZones: string[];
  endDate?: string;
  tags: TagDto[];
}

/** Only the settings that change; an endDate of null lets the reservation run until cancelled. */
export interface ModifyCapacityReservationInput {
  capacityPerZone?: number;
  endDate?: string | null;
}

export function toCapacityReservationDto(
  reservation: DBCapacityReservation,
): CapacityReservationDto {
  return {
    id: reservation.DBCapacityReservationIdentifier ?? '',
    name: reservation.DBCapacityReservationName ?? '',
    arn: reservation.DBCapacityReservationArn ?? null,
    state: reservation.State ?? '',
    engine: reservation.Engine ?? '',
    instanceClass: reservation.DBInstanceClass ?? '',
    licenseModel: reservation.LicenseModel ?? null,
    capacityPerZone: reservation.ReservedCapacityPerAvailabilityZone ?? 0,
    zones: (reservation.AvailableCapacityPerAvailabilityZoneList ?? []).map((zone) => ({
      availabilityZone: zone.AvailabilityZone ?? '',
      availableCapacity: zone.AvailableCapacity ?? 0,
    })),
    createdTime: toIsoString(reservation.CreateDate),
    startDate: toIsoString(reservation.StartDate),
    endDate: toIsoString(reservation.EndDate),
    commitmentEndDate: toIsoString(reservation.CommitmentInfo?.CommitmentEndDate),
    tags: toTagDtos(reservation.TagList),
  };
}

/** Every reservation, the cancelled and expired ones included. */
export async function listCapacityReservations(
  context: RdsContext,
): Promise<CapacityReservationDto[]> {
  const reservations: CapacityReservationDto[] = [];
  const pages = paginateDescribeDBCapacityReservations(
    { client: context.rds() },
    { MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    reservations.push(...(page.DBCapacityReservations ?? []).map(toCapacityReservationDto));
  }
  return reservations;
}

/** Throws DBCapacityReservationNotFoundFault (404) for a missing reservation. */
export async function getCapacityReservation(
  context: RdsContext,
  id: string,
): Promise<CapacityReservationDto> {
  const result = await context
    .rds()
    .send(new DescribeDBCapacityReservationsCommand({ DBCapacityReservationIdentifier: id }));
  const [reservation] = result.DBCapacityReservations ?? [];
  if (!reservation) {
    throw Object.assign(new Error(`DB capacity reservation ${id} does not exist.`), {
      name: 'DBCapacityReservationNotFoundFault',
      $metadata: { httpStatusCode: 404 },
    });
  }
  return toCapacityReservationDto(reservation);
}

export async function createCapacityReservation(
  context: RdsContext,
  input: CreateCapacityReservationInput,
): Promise<CapacityReservationDto> {
  const result = await context.rds().send(
    new CreateDBCapacityReservationCommand({
      DBCapacityReservationName: input.name,
      Engine: input.engine,
      DBInstanceClass: input.instanceClass,
      CapacityPerAvailabilityZone: input.capacityPerZone,
      AvailabilityZones: input.availabilityZones,
      EndDate: input.endDate === undefined ? undefined : new Date(input.endDate),
      Tags: input.tags.map(({ key, value }) => ({ Key: key, Value: value })),
    }),
  );
  return toCapacityReservationDto(result.DBCapacityReservation ?? {});
}

/**
 * Changes only what `input` names. Throws InvalidDBCapacityReservationStateFault (409) for a
 * reservation that is not active, also for the second that a change takes.
 */
export async function modifyCapacityReservation(
  context: RdsContext,
  id: string,
  input: ModifyCapacityReservationInput,
): Promise<CapacityReservationDto> {
  const result = await context.rds().send(
    new ModifyDBCapacityReservationCommand({
      DBCapacityReservationIdentifier: id,
      CapacityPerAvailabilityZone: input.capacityPerZone,
      ...(input.endDate !== undefined &&
        (input.endDate === null
          ? { EndDateType: 'unlimited' as const }
          : { EndDateType: 'limited' as const, EndDate: new Date(input.endDate) })),
    }),
  );
  return toCapacityReservationDto(result.DBCapacityReservation ?? {});
}

/** Throws InvalidDBCapacityReservationStateFault (409) for one that is not active. */
export async function cancelCapacityReservation(context: RdsContext, id: string): Promise<void> {
  await context
    .rds()
    .send(new CancelDBCapacityReservationCommand({ DBCapacityReservationIdentifier: id }));
}
