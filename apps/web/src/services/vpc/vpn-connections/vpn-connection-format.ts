import type { VpnConnectionSummary } from './vpn-connections-api';

export function formatRouting({ staticRoutesOnly }: VpnConnectionSummary): string {
  return staticRoutesOnly ? 'Static' : 'Dynamic';
}
