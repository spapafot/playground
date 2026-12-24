import { formatStateLabel } from '../../ec2/ec2-format';
import type { NatGatewayAddress, NatGatewaySummary } from './nat-gateways-api';

const GONE_STATES = new Set(['deleting', 'deleted', 'failed']);

/** "Public" or "Private". */
export function formatConnectivityType(connectivityType: string | null): string {
  return formatStateLabel(connectivityType);
}

export function primaryAddress(gateway: NatGatewaySummary): NatGatewayAddress | undefined {
  return gateway.addresses.find((address) => address.isPrimary);
}

export function secondaryAddresses(gateway: NatGatewaySummary): NatGatewayAddress[] {
  return gateway.addresses.filter((address) => !address.isPrimary);
}

/** A gateway that is deleted, on its way out or failed takes no changes. */
export function isUsable(gateway: NatGatewaySummary): boolean {
  return !GONE_STATES.has(gateway.state ?? '');
}
