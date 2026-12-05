import type { Elbv2LoadBalancerType } from './load-balancer-types';

export const DEFAULT_LISTENER_PORT = 80;
const MIN_PORT = 1;
const MAX_PORT = 65_535;

/** The listener protocols Playground offers; HTTPS and TLS need certificates the emulator lacks. */
export const LISTENER_PROTOCOLS: Readonly<Record<Elbv2LoadBalancerType, readonly string[]>> = {
  application: ['HTTP'],
  network: ['TCP', 'UDP', 'TCP_UDP'],
  gateway: [],
};

/** The target group protocols a listener can forward to. */
export function targetGroupProtocolsFor(
  type: Elbv2LoadBalancerType,
  listenerProtocol: string | undefined,
): readonly string[] {
  if (type === 'application') return ['HTTP', 'HTTPS'];
  if (type === 'gateway') return ['GENEVE'];
  return listenerProtocol ? [listenerProtocol] : [];
}

export function validatePort(text: string): string | undefined {
  const port = Number(text);
  return text.trim() !== '' && Number.isInteger(port) && port >= MIN_PORT && port <= MAX_PORT
    ? undefined
    : 'Enter a port from 1 to 65535.';
}
