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
import type { VpnConnectionSettings, VpnNetworkCidrs } from './vpn-connections-api';

export interface VpnConnectionDraft {
  virtualPrivateGatewayId: string | null;
  /** Whether the form also creates the customer gateway. */
  isNewCustomerGateway: boolean;
  customerGatewayId: string | null;
  newCustomerGateway: CustomerGatewayDraft;
  staticRoutesOnly: boolean;
  staticPrefixes: readonly string[];
  networkCidrs: VpnNetworkCidrs;
  tunnels: readonly TunnelDraft[];
}

export const EMPTY_VPN_CONNECTION: VpnConnectionDraft = {
  virtualPrivateGatewayId: null,
  isNewCustomerGateway: false,
  customerGatewayId: null,
  newCustomerGateway: EMPTY_CUSTOMER_GATEWAY,
  staticRoutesOnly: false,
  staticPrefixes: [],
  networkCidrs: EMPTY_NETWORK_CIDRS,
  tunnels: [DEFAULT_TUNNEL, DEFAULT_TUNNEL],
};

function toCustomerGateway(
  draft: VpnConnectionDraft,
): { id: string } | CustomerGatewaySettings | null {
  if (draft.isNewCustomerGateway) return toCustomerGatewaySettings(draft.newCustomerGateway);
  return draft.customerGatewayId ? { id: draft.customerGatewayId } : null;
}

/** Null while a field is invalid. */
export function toVpnConnectionSettings(draft: VpnConnectionDraft): VpnConnectionSettings | null {
  const { virtualPrivateGatewayId, staticRoutesOnly, tunnels } = draft;
  const customerGateway = toCustomerGateway(draft);
  const networkCidrs = toNetworkCidrs(draft.networkCidrs, 'ipv4');
  // The prefixes are kept but not sent when the routing changes back to dynamic
  const staticRoutes = staticRoutesOnly ? toStaticRoutes(draft.staticPrefixes) : [];
  if (!virtualPrivateGatewayId || !customerGateway || !networkCidrs || !staticRoutes) return null;
  if (validateTunnels(tunnels).some(hasTunnelErrors)) return null;
  return {
    target: { virtualPrivateGatewayId },
    customerGateway,
    staticRoutesOnly,
    staticRoutes,
    ...networkCidrs,
    tunnels: tunnels.map(toTunnelSettings),
  };
}
