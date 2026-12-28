import { parseWholeNumber } from '../../../../utils/duration';
import type { PortRange, ServerProtocol } from '../runtime-types';

export const MIN_PORT = 8000;
export const MAX_PORT = 12_000;
/** AgentCore uses it itself. */
const RESERVED_PORT = 8443;
const MAX_ALLOWED_PORTS = 5;
const PATH_PATTERN = /^[A-Za-z0-9\-._~/%]*$/;
const RANGE_PATTERN = /^(\d+)(?:\s*-\s*(\d+))?$/;

/** What AgentCore calls when an agent names no port and no path of its own. */
export const PROTOCOL_DEFAULTS: Readonly<Record<ServerProtocol, { port: number; path: string }>> = {
  HTTP: { port: 8080, path: '/invocations' },
  MCP: { port: 8000, path: '/mcp' },
  A2A: { port: 9000, path: '/' },
  AGUI: { port: 8080, path: '/invocations' },
};

/** The port and the path as the form shows them, the path without its first slash. */
export interface ServerAddressValues {
  serverPort: string;
  serverPath: string;
}

export function serverAddressValues(
  protocol: ServerProtocol,
  port: number | null = null,
  path: string | null = null,
): ServerAddressValues {
  const defaults = PROTOCOL_DEFAULTS[protocol];
  return {
    serverPort: String(port ?? defaults.port),
    serverPath: (path ?? defaults.path).replace(/^\//, ''),
  };
}

/** The defaults of the new protocol replace those of the old one, but not what the user typed. */
export function addressForProtocol(
  values: ServerAddressValues,
  from: ServerProtocol,
  to: ServerProtocol,
): ServerAddressValues {
  const [before, after] = [serverAddressValues(from), serverAddressValues(to)];
  return {
    serverPort: values.serverPort === before.serverPort ? after.serverPort : values.serverPort,
    serverPath: values.serverPath === before.serverPath ? after.serverPath : values.serverPath,
  };
}

/** Null for a default, so that the agent follows its protocol. */
export function toServerAddress(
  { serverPort, serverPath }: ServerAddressValues,
  protocol: ServerProtocol,
): { serverPort: number | null; serverPath: string | null } {
  const defaults = PROTOCOL_DEFAULTS[protocol];
  const port = Number(serverPort);
  const path = `/${serverPath.trim().replace(/^\/+/, '')}`;
  return {
    serverPort: port === defaults.port ? null : port,
    serverPath: path === defaults.path ? null : path,
  };
}

function isUsablePort(port: number | null): port is number {
  return port !== null && port >= MIN_PORT && port <= MAX_PORT && port !== RESERVED_PORT;
}

export function serverPortError(text: string): string | null {
  return isUsablePort(parseWholeNumber(text))
    ? null
    : 'Enter a value between 8000 and 12000, except 8443.';
}

export function serverPathError(text: string): string | null {
  return PATH_PATTERN.test(text.trim())
    ? null
    : 'Use letters, numbers and the characters - . _ ~ / %.';
}

export function formatPorts(ranges: readonly PortRange[]): string {
  return ranges.map(({ from, to }) => (from === to ? String(from) : `${from}-${to}`)).join(', ');
}

function parseRange(text: string): PortRange | null {
  const [, from, to] = RANGE_PATTERN.exec(text) ?? [];
  return from ? { from: Number(from), to: Number(to ?? from) } : null;
}

/** "8080, 9000-9010" as ranges. An entry that is none is left out, see allowedPortsError. */
export function parsePorts(text: string): PortRange[] {
  return portEntries(text).flatMap((entry) => parseRange(entry) ?? []);
}

function portEntries(text: string): string[] {
  return text
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function allowedPortsError(text: string): string | null {
  const entries = portEntries(text);
  const ranges = parsePorts(text);
  if (entries.length === 0) return 'Enter at least one port.';
  if (ranges.length < entries.length) return 'Enter ports and ranges such as 8080, 9000-9010.';
  if (ranges.length > MAX_ALLOWED_PORTS) return 'Enter up to 5 ports or ranges.';
  const isUsable = ranges.every(
    ({ from, to }) =>
      from <= to &&
      isUsablePort(from) &&
      isUsablePort(to) &&
      (from > RESERVED_PORT || to < RESERVED_PORT),
  );
  if (!isUsable) return 'Use ports between 8000 and 12000, without 8443.';
  const sorted = [...ranges].sort((first, second) => first.from - second.from);
  const hasOverlap = sorted.some((range, index) => {
    const next = sorted[index + 1];
    return next !== undefined && range.to >= next.from;
  });
  return hasOverlap ? 'Name each port only once.' : null;
}
