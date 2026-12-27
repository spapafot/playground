/**
 * The emulator opens each served database engine (and each proxy) on its own listener. Up to
 * release 1.0.553 it published the address it bound inside the container: 0.0.0.0, a wildcard no
 * client can dial, so Playground shows the emulator's own host instead. docker-compose.yml
 * publishes the listener port range on loopback. Since 1.0.1111 it publishes 127.0.0.1. From
 * 1.0.1166 to 1.0.1341 Aurora cluster endpoints were AWS-style names under .localhost
 * ("<cluster>.cluster-<id>.us-east-1.rds.localhost") on the cluster port. Only browsers resolve
 * such names (Node and database clients on Windows answer ENOTFOUND), so they are shown as the
 * emulator's host as well. Since 1.0.1407 the writer and the reader endpoint of a cluster each
 * carry a port in the address ("127.0.0.1:9304"), and the cluster's own port is the requested one.
 */
const WILDCARD_HOSTS = new Set(['0.0.0.0', '::', '[::]']);
const LOOPBACK_DOMAIN = '.localhost';

export interface EndpointDto {
  address: string;
  port: number | null;
}

/** The host a client on this machine dials for an address the emulator published. */
export function dialableHost(address: string, emulatorHost: string): string {
  const isLoopbackName = address.toLowerCase().endsWith(LOOPBACK_DOMAIN);
  return WILDCARD_HOSTS.has(address) || isLoopbackName ? emulatorHost : address;
}

/** "host:port" or "[ipv6]:port"; a bare IPv6 address such as "::" has no port. */
const HOST_PORT_PATTERN = /^(?:\[(?<ipv6>[^\]]+)\]|(?<host>[^:]+)):(?<port>\d+)$/;

function splitHostPort(value: string): { host: string; port: number | null } {
  const groups = HOST_PORT_PATTERN.exec(value)?.groups;
  if (!groups) return { host: value, port: null };
  const host = groups.ipv6 === undefined ? groups.host : `[${groups.ipv6}]`;
  return { host: host ?? value, port: Number(groups.port) };
}

/** An address with its own port ("127.0.0.1:9304") keeps that port over the given one. */
export function toEndpointDto(
  address: string | undefined,
  port: number | undefined,
  emulatorHost: string,
): EndpointDto | null {
  if (!address) return null;
  const parsed = splitHostPort(address);
  return { address: dialableHost(parsed.host, emulatorHost), port: parsed.port ?? port ?? null };
}

/** A proxy publishes "host:port" in one string, for example "0.0.0.0:9318". */
export function parseHostPort(value: string | undefined, emulatorHost: string): EndpointDto | null {
  return toEndpointDto(value, undefined, emulatorHost);
}

/** The host part of the emulator endpoint URL, for example 127.0.0.1. */
export function emulatorHostFrom(emulatorEndpoint: string): string {
  return new URL(emulatorEndpoint).hostname;
}
