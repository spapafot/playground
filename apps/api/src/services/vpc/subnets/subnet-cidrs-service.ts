import {
  AssociateSubnetCidrBlockCommand,
  CreateSubnetCidrReservationCommand,
  DeleteSubnetCidrReservationCommand,
  DisassociateSubnetCidrBlockCommand,
  type EC2Client,
  GetSubnetCidrReservationsCommand,
  type SubnetCidrReservation,
  type SubnetCidrReservationType,
} from '@aws-sdk/client-ec2';
import { notFoundError } from '../vpc-errors.js';
import { activeIpv6Association, describeSubnet } from './subnets-service.js';

export interface SubnetIpv6CidrBlock {
  associationId: string;
  cidrBlock: string;
}

export async function addSubnetIpv6CidrBlock(
  client: EC2Client,
  subnetId: string,
  cidrBlock: string,
): Promise<SubnetIpv6CidrBlock> {
  const output = await client.send(
    new AssociateSubnetCidrBlockCommand({ SubnetId: subnetId, Ipv6CidrBlock: cidrBlock }),
  );
  return {
    associationId: output.Ipv6CidrBlockAssociation?.AssociationId ?? '',
    cidrBlock: output.Ipv6CidrBlockAssociation?.Ipv6CidrBlock ?? cidrBlock,
  };
}

/** DisassociateSubnetCidrBlock takes no subnet ID, so the block is looked up in this one first. */
export async function removeSubnetIpv6CidrBlock(
  client: EC2Client,
  subnetId: string,
  associationId: string,
): Promise<void> {
  const subnet = await describeSubnet(client, subnetId);
  if (activeIpv6Association(subnet)?.AssociationId !== associationId) {
    throw notFoundError(
      'InvalidSubnetCidrBlockAssociationID.NotFound',
      'CIDR block association',
      associationId,
    );
  }
  await client.send(new DisassociateSubnetCidrBlockCommand({ AssociationId: associationId }));
}

export interface CidrReservationSummary {
  reservationId: string;
  subnetId: string;
  ipVersion: 'ipv4' | 'ipv6';
  cidrBlock: string;
  /** "prefix" for prefix delegation, "explicit" for addresses assigned by hand. */
  reservationType: string | null;
  description: string | null;
}

export function toCidrReservationSummary(
  reservation: SubnetCidrReservation,
): CidrReservationSummary {
  const cidrBlock = reservation.Cidr ?? '';
  return {
    reservationId: reservation.SubnetCidrReservationId ?? '',
    subnetId: reservation.SubnetId ?? '',
    ipVersion: cidrBlock.includes(':') ? 'ipv6' : 'ipv4',
    cidrBlock,
    reservationType: reservation.ReservationType ?? null,
    description: reservation.Description || null,
  };
}

/** The IPv4 reservations of a subnet, then its IPv6 ones. */
export async function listCidrReservations(
  client: EC2Client,
  subnetId: string,
): Promise<CidrReservationSummary[]> {
  const reservations: CidrReservationSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await client.send(
      new GetSubnetCidrReservationsCommand({ SubnetId: subnetId, NextToken: nextToken }),
    );
    reservations.push(
      ...(page.SubnetIpv4CidrReservations ?? []).map(toCidrReservationSummary),
      ...(page.SubnetIpv6CidrReservations ?? []).map(toCidrReservationSummary),
    );
    nextToken = page.NextToken;
  } while (nextToken);
  return reservations.sort((first, second) => first.ipVersion.localeCompare(second.ipVersion));
}

export interface CreateCidrReservationInput {
  reservationType: SubnetCidrReservationType;
  cidrBlock: string;
  description?: string;
}

export async function createCidrReservation(
  client: EC2Client,
  subnetId: string,
  input: CreateCidrReservationInput,
): Promise<CidrReservationSummary> {
  const output = await client.send(
    new CreateSubnetCidrReservationCommand({
      SubnetId: subnetId,
      ReservationType: input.reservationType,
      Cidr: input.cidrBlock,
      Description: input.description || undefined,
    }),
  );
  return toCidrReservationSummary(output.SubnetCidrReservation ?? {});
}

export async function deleteCidrReservation(
  client: EC2Client,
  subnetId: string,
  reservationId: string,
): Promise<void> {
  const reservations = await listCidrReservations(client, subnetId);
  if (!reservations.some((reservation) => reservation.reservationId === reservationId)) {
    throw notFoundError(
      'InvalidSubnetCidrReservationID.NotFound',
      'subnet CIDR reservation',
      reservationId,
    );
  }
  await client.send(
    new DeleteSubnetCidrReservationCommand({ SubnetCidrReservationId: reservationId }),
  );
}
