import { validatePrivateAddress } from '../components/cidr';
import type { NatConnectivityType } from './nat-gateways-api';

export interface NatGatewayDraft {
  subnetId: string | null;
  connectivityType: NatConnectivityType;
  allocationId: string | null;
  secondaryAllocationId: string | null;
  /** Empty lets the emulator pick an address. */
  privateIpAddress: string;
}

export interface NatGatewayErrors {
  subnetId?: string;
  allocationId?: string;
  privateIpAddress?: string;
}

export const EMPTY_NAT_GATEWAY_DRAFT: NatGatewayDraft = {
  subnetId: null,
  connectivityType: 'public',
  allocationId: null,
  secondaryAllocationId: null,
  privateIpAddress: '',
};

export function validateNatGateway(
  draft: NatGatewayDraft,
  subnetCidr: string | null,
): NatGatewayErrors {
  const isPublic = draft.connectivityType === 'public';
  const privateIpAddress = draft.privateIpAddress.trim();
  return {
    subnetId: draft.subnetId ? undefined : 'Select a subnet.',
    allocationId:
      isPublic && !draft.allocationId ? 'Select an Elastic IP or allocate one.' : undefined,
    privateIpAddress:
      !isPublic && privateIpAddress
        ? validatePrivateAddress(privateIpAddress, subnetCidr)
        : undefined,
  };
}
