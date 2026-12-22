import type { Elbv2LoadBalancerType } from './load-balancer-types';

export const DEFAULT_LISTENER_PORT = 80;
const MIN_PORT = 1;
const MAX_PORT = 65_535;

/** The listener protocols of each load balancer type; a Gateway one has a single IP listener. */
export const LISTENER_PROTOCOLS: Readonly<Record<Elbv2LoadBalancerType, readonly string[]>> = {
  application: ['HTTP', 'HTTPS'],
  network: ['TCP', 'UDP', 'TCP_UDP', 'TLS'],
  gateway: [],
};

const SECURE_PROTOCOLS: readonly string[] = ['HTTPS', 'TLS', 'SSL'];

/** Whether a listener of the protocol, Classic ones included, needs a certificate. */
export function isSecureProtocol(protocol: string): boolean {
  return SECURE_PROTOCOLS.includes(protocol);
}

/** The target group protocols a listener can forward to. */
export function targetGroupProtocolsFor(
  type: Elbv2LoadBalancerType,
  listenerProtocol: string | undefined,
): readonly string[] {
  if (type === 'application') return ['HTTP', 'HTTPS'];
  if (type === 'gateway') return ['GENEVE'];
  // A TLS listener can decrypt the traffic (TCP) or encrypt it again (TLS)
  if (listenerProtocol === 'TLS') return ['TCP', 'TLS'];
  return listenerProtocol ? [listenerProtocol] : [];
}

export function validatePort(text: string): string | undefined {
  const port = Number(text);
  return text.trim() !== '' && Number.isInteger(port) && port >= MIN_PORT && port <= MAX_PORT
    ? undefined
    : 'Enter a port from 1 to 65535.';
}
