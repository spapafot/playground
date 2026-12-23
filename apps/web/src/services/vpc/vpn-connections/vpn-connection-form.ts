import {
  type CustomerGatewayDraft,
  EMPTY_CUSTOMER_GATEWAY,
  toCustomerGatewaySettings,
} from '../customer-gateways/customer-gateway-form';
import type { CustomerGatewaySettings } from '../customer-gateways/customer-gateways-api';
import { EMPTY_NETWORK_CIDRS, toNetworkCidrs } from './network-cidrs';
import { toStaticRoutes } from './static-prefixes';
import {
  DEFAULT_TUNNEL,
  hasTunnelErrors,
  toTunnelSettings,
  type TunnelDraft,
  validateTunnels,
} from './tunnel-form';
import type {
  InsideIpVersion,
  OutsideIpAddressType,
  TunnelBandwidth,
  VpnConnectionSettings,
  VpnNetworkCidrs,
  VpnTargetGateway,
} from './vpn-connections-api';

export type TargetGatewayType = 'virtual-private-gateway' | 'transit-gateway';

export interface VpnConnectionDraft {
  targetType: TargetGatewayType;
  virtualPrivateGatewayId: string | null;
  transitGatewayId: string | null;
  /** Whether the form also creates the customer gateway. */
  isNewCustomerGateway: boolean;
  customerGatewayId: string | null;
  newCustomerGateway: CustomerGatewayDraft;
  staticRoutesOnly: boolean;
  staticPrefixes: readonly string[];
  networkCidrs: VpnNetworkCidrs;
  /** Only for a transit gateway, like the three below. */
  insideIpVersion: InsideIpVersion;
  outsideIpAddressType: OutsideIpAddressType;
  tunnelBandwidth: TunnelBandwidth;
  enableAcceleration: boolean;
  tunnels: readonly TunnelDraft[];
}

export const EMPTY_VPN_CONNECTION: VpnConnectionDraft = {
  targetType: 'virtual-private-gateway',
  virtualPrivateGatewayId: null,
  transitGatewayId: null,
  isNewCustomerGateway: false,
  customerGatewayId: null,
  newCustomerGateway: EMPTY_CUSTOMER_GATEWAY,
  staticRoutesOnly: false,
  staticPrefixes: [],
  networkCidrs: EMPTY_NETWORK_CIDRS,
  insideIpVersion: 'ipv4',
  outsideIpAddressType: 'PublicIpv4',
  tunnelBandwidth: 'standard',
  enableAcceleration: false,
  tunnels: [DEFAULT_TUNNEL, DEFAULT_TUNNEL],
};

function toCustomerGateway(
  draft: VpnConnectionDraft,
): { id: string } | CustomerGatewaySettings | null {
  if (draft.isNewCustomerGateway) return toCustomerGatewaySettings(draft.newCustomerGateway);
  return draft.customerGatewayId ? { id: draft.customerGatewayId } : null;
}

function toTarget(draft: VpnConnectionDraft): VpnTargetGateway | null {
  const { transitGatewayId, virtualPrivateGatewayId } = draft;
  if (draft.targetType === 'transit-gateway') return transitGatewayId ? { transitGatewayId } : null;
  return virtualPrivateGatewayId ? { virtualPrivateGatewayId } : null;
}

/** The IP version inside the tunnels, which only a transit gateway lets you choose. */
export function insideIpVersionOf(draft: VpnConnectionDraft): InsideIpVersion {
  return draft.targetType === 'transit-gateway' ? draft.insideIpVersion : 'ipv4';
}

/** The static routes of a transit gateway are in its route tables. */
export function hasStaticPrefixes(draft: VpnConnectionDraft): boolean {
  return draft.staticRoutesOnly && draft.targetType === 'virtual-private-gateway';
}

/** Null while a field is invalid. */
export function toVpnConnectionSettings(draft: VpnConnectionDraft): VpnConnectionSettings | null {
  const { staticRoutesOnly, tunnels } = draft;
  const hasTransitGateway = draft.targetType === 'transit-gateway';
  const target = toTarget(draft);
  const insideIpVersion = insideIpVersionOf(draft);
  const customerGateway = toCustomerGateway(draft);
  const networkCidrs = toNetworkCidrs(draft.networkCidrs, insideIpVersion);
  // The prefixes are kept but not sent when the routing changes back to dynamic
  const staticRoutes = hasStaticPrefixes(draft) ? toStaticRoutes(draft.staticPrefixes) : [];
  if (!target || !customerGateway || !networkCidrs || !staticRoutes) return null;
  if (validateTunnels(tunnels, insideIpVersion).some(hasTunnelErrors)) return null;
  return {
    target,
    customerGateway,
    staticRoutesOnly,
    staticRoutes,
    ...networkCidrs,
    insideIpVersion,
    // The options of a transit gateway are kept but not sent for the other target
    outsideIpAddressType: hasTransitGateway ? draft.outsideIpAddressType : 'PublicIpv4',
    tunnelBandwidth: hasTransitGateway ? draft.tunnelBandwidth : 'standard',
    enableAcceleration: hasTransitGateway && draft.enableAcceleration,
    tunnels: tunnels.map(toTunnelSettings),
  };
}
