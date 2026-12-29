import { containsCidr, parseIpv4Cidr } from '../../vpc/components/cidr';
import type { IpAddressChange, NetworkInterfaceSummary } from './network-interface-types';

const HOST_PREFIX = '/32';

export const DUPLICATE_ADDRESS_ERROR = 'This address is already in the list.';

/** The edits of one address family: addresses to give up, and rows for the new ones. */
export interface AddressFamilyDraft {
  unassigned: string[];
  /** An empty row asks EC2 to choose the address. */
  added: string[];
}

export interface IpAddressDraft {
  ipv4: AddressFamilyDraft;
  ipv6: AddressFamilyDraft;
  allowReassignment: boolean;
}

export const EMPTY_IP_ADDRESS_DRAFT: IpAddressDraft = {
  ipv4: { unassigned: [], added: [] },
  ipv6: { unassigned: [], added: [] },
  allowReassignment: false,
};

export function isIpv6Address(address: string): boolean {
  if (!address.includes(':') || /[^0-9a-f:.]/i.test(address)) return false;
  // The URL parser validates bracketed IPv6 addresses, the short forms too
  return URL.canParse(`http://[${address}]/`);
}

export function validateNewIpv4(address: string, subnetCidrBlock: string | null): string | null {
  const parsed = parseIpv4Cidr(`${address}${HOST_PREFIX}`);
  if (!parsed) return 'Enter an IPv4 address, such as 172.31.0.10.';
  const subnet = subnetCidrBlock ? parseIpv4Cidr(subnetCidrBlock) : null;
  if (subnet && !containsCidr(subnet, parsed)) {
    return `The address must be in the subnet's range, ${subnetCidrBlock}.`;
  }
  return null;
}

export function validateNewIpv6(address: string): string | null {
  return isIpv6Address(address) ? null : 'Enter an IPv6 address, such as 2001:db8::10.';
}

/** One error or null per added row. Empty rows are fine: EC2 chooses their address. */
export function addedAddressErrors(
  family: AddressFamilyDraft,
  existing: readonly string[],
  validate: (address: string) => string | null,
): Array<string | null> {
  return family.added.map((text, index) => {
    const address = text.trim();
    if (!address) return null;
    const isDuplicate =
      existing.includes(address) ||
      family.added.some((other, otherIndex) => otherIndex < index && other.trim() === address);
    return isDuplicate ? DUPLICATE_ADDRESS_ERROR : validate(address);
  });
}

/** The draft without the addresses that the interface lost since they were marked. */
export function withoutGoneAddresses(
  family: AddressFamilyDraft,
  existing: readonly string[],
): AddressFamilyDraft {
  return {
    ...family,
    unassigned: family.unassigned.filter((address) => existing.includes(address)),
  };
}

/** How many addresses of the family the interface holds after the change. */
export function addressCountAfter(family: AddressFamilyDraft, existingCount: number): number {
  return existingCount - family.unassigned.length + family.added.length;
}

export function ipv4AddressesOf(networkInterface: NetworkInterfaceSummary): string[] {
  const { privateIpAddress, secondaryPrivateIpAddresses } = networkInterface;
  return privateIpAddress
    ? [privateIpAddress, ...secondaryPrivateIpAddresses]
    : secondaryPrivateIpAddresses;
}

export function hasChanges({ ipv4, ipv6 }: IpAddressDraft): boolean {
  return [ipv4, ipv6].some((family) => family.unassigned.length > 0 || family.added.length > 0);
}

export function toIpAddressChange(draft: IpAddressDraft): IpAddressChange {
  const chosen = (family: AddressFamilyDraft) =>
    family.added.map((address) => address.trim()).filter(Boolean);
  const assignIpv4 = chosen(draft.ipv4);
  const assignIpv6 = chosen(draft.ipv6);
  return {
    unassignIpv4: draft.ipv4.unassigned,
    assignIpv4,
    assignIpv4Count: draft.ipv4.added.length - assignIpv4.length,
    unassignIpv6: draft.ipv6.unassigned,
    assignIpv6,
    assignIpv6Count: draft.ipv6.added.length - assignIpv6.length,
    allowReassignment: draft.allowReassignment,
  };
}
