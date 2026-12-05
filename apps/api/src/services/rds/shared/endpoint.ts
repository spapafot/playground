/**
 * The emulator opens each served database engine (and each proxy) on its own listener and
 * publishes the address it bound inside the container: 0.0.0.0, a wildcard no client can dial.
 * docker-compose.yml publishes the listener port range on loopback, so Playground shows the
 * emulator's own host with the published port instead.
 */
const WILDCARD_HOSTS = new Set(['0.0.0.0', '::', '[::]']);

export interface EndpointDto {
  address: string;
  port: number | null;
}

/** The host a client on this machine dials for an address the emulator published. */
export function dialableHost(address: string, emulatorHost: string): string {
  return WILDCARD_HOSTS.has(address) ? emulatorHost : address;
}

export function toEndpointDto(
  address: string | undefined,
  port: number | undefined,
  emulatorHost: string,
): EndpointDto | null {
  if (!address) return null;
  return { address: dialableHost(address, emulatorHost), port: port ?? null };
}

/** A proxy publishes "host:port" in one string, for example "0.0.0.0:9318". */
export function parseHostPort(value: string | undefined, emulatorHost: string): EndpointDto | null {
  if (!value) return null;
  const separator = value.lastIndexOf(':');
  const portText = separator === -1 ? '' : value.slice(separator + 1);
  if (separator === -1 || !/^\d+$/.test(portText)) {
    return { address: dialableHost(value, emulatorHost), port: null };
  }
  return {
    address: dialableHost(value.slice(0, separator), emulatorHost),
    port: Number(portText),
  };
}

/** The host part of the emulator endpoint URL, for example 127.0.0.1. */
export function emulatorHostFrom(emulatorEndpoint: string): string {
  return new URL(emulatorEndpoint).hostname;
}
