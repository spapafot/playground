import Alert from '@cloudscape-design/components/alert';

const LIMITS = {
  'network-acl-rules':
    'The emulator filters the connections between instances with these rules. It does not filter pings or the traffic from a load balancer to its targets.',
  'route-propagation':
    'The emulator stores route propagation, but it adds no route of a VPN connection to the route table. Add these routes in Edit routes.',
  'vpn-connections':
    'The emulator stores VPN connections, but it brings no tunnel up: the status stays Down, no traffic flows and nothing is written to the tunnel logs.',
  'client-vpn':
    'The emulator stores Client VPN endpoints, but no client can connect to them, and nothing is written to the connection log.',
  'domain-verification':
    'The emulator looks up no DNS record: every check succeeds, and endpoints can use the name before it.',
  'traffic-mirroring': 'The emulator stores traffic mirror sessions, but it mirrors no traffic.',
  'route-servers':
    'The emulator stores route servers, but it opens no BGP session: every peer stays Down and no route reaches a route table.',
} as const;

export type EmulatorLimit = keyof typeof LIMITS;

/** What the emulator stores without acting on it, which nothing else on the page would show. */
export function EmulatorLimitAlert({ limit }: { limit: EmulatorLimit }) {
  return <Alert type="info">{LIMITS[limit]}</Alert>;
}
