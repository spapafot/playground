import { MISSING_VALUE } from '../../ec2/ec2-format';
import { vpcPaths } from '../vpc-paths';

const HOSTNAME_TYPE_LABELS: Readonly<Record<string, string>> = {
  'ip-name': 'IP name',
  'resource-name': 'Resource name',
};

/** "IP name" / "Resource name", as the console words the hostname type. */
export function formatHostnameType(hostnameType: string | null): string {
  if (!hostnameType) return MISSING_VALUE;
  return HOSTNAME_TYPE_LABELS[hostnameType] ?? hostnameType;
}

/** "Yes (public)" when the subnet's route table routes to an internet gateway (convention). */
export function formatInternetAccess(internetAccess: boolean): string {
  return internetAccess ? 'Yes (public)' : 'No';
}

/** URL filter keys of the Subnets list, so other pages can link to a filtered view. */
export const SUBNET_LIST_FILTER_KEYS = { subnetId: 'subnetId', vpcId: 'vpcId' } as const;

/** The Subnets list showing only these subnets, as Create subnet leads to it. */
export function subnetsFilteredPath(subnetIds: readonly string[]): string {
  const search = new URLSearchParams(
    subnetIds.map((subnetId) => [SUBNET_LIST_FILTER_KEYS.subnetId, subnetId]),
  );
  const text = search.toString();
  return text ? `${vpcPaths.subnets}?${text}` : vpcPaths.subnets;
}
