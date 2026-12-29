import { describe, expect, it } from 'vitest';

import {
  addressForProtocol,
  allowedPortsError,
  describePorts,
  formatPorts,
  type PortEntry,
  portEntries,
  serverAddressValues,
  serverPathError,
  serverPortError,
  toPortRanges,
  toServerAddress,
} from './server-ports';

function ports(...texts: string[]): PortEntry[] {
  return texts.map((text) => ({ kind: text.includes('-') ? 'RANGE' : 'PORT', text }));
}

describe('server-ports', () => {
  it('should follow the defaults of a new protocol but keep a typed port', () => {
    // Arrange
    const http = serverAddressValues('HTTP');

    // Act
    const untouched = addressForProtocol(http, 'HTTP', 'MCP');
    const typed = addressForProtocol({ ...http, serverPort: '9100' }, 'HTTP', 'MCP');

    // Assert
    expect(http).toEqual({ serverPort: '8080', serverPath: 'invocations' });
    expect(untouched).toEqual({ serverPort: '8000', serverPath: 'mcp' });
    expect(typed).toEqual({ serverPort: '9100', serverPath: 'mcp' });
  });

  it('should save a default as null and everything else as it was typed', () => {
    expect(toServerAddress(serverAddressValues('A2A'), 'A2A')).toEqual({
      serverPort: null,
      serverPath: null,
    });
    expect(toServerAddress({ serverPort: '8090', serverPath: ' run/me ' }, 'HTTP')).toEqual({
      serverPort: 8090,
      serverPath: '/run/me',
    });
  });

  it('should save a path with one leading slash, also when one was typed', () => {
    const typed = (serverPath: string) =>
      toServerAddress({ serverPort: '8080', serverPath }, 'HTTP').serverPath;
    expect(typed('/invocations')).toBeNull();
    expect(typed('//run/me')).toBe('/run/me');
  });

  it.each(['', '80', '7999', '12001', '8443', '8080.5', 'x'])('should refuse port "%s"', (port) => {
    expect(serverPortError(port)).toBe('Enter a value between 8000 and 12000, except 8443.');
  });

  it('should refuse a path with a space', () => {
    expect(serverPathError('a b')).not.toBeNull();
    expect(serverPathError('')).toBeNull();
  });

  it('should read ports and ranges and write them again', () => {
    // Act
    const ranges = toPortRanges(ports(' 8080', '9000 - 9010 ', ''));

    // Assert
    expect(ranges).toEqual([
      { from: 8080, to: 8080 },
      { from: 9000, to: 9010 },
    ]);
    expect(formatPorts(ranges)).toBe('8080, 9000-9010');
    expect(describePorts(portEntries(ranges))).toBe('8080, 9000-9010');
    expect(portEntries(ranges)).toEqual(ports('8080', '9000-9010'));
    expect(allowedPortsError(ports('8080', '9000-9010'))).toBeNull();
  });

  it.each([
    [[''], 'Enter at least one port.'],
    [['8080', 'x'], 'Enter a port such as 8080 or a port range such as 9000-9010.'],
    [['8001', '8002', '8003', '8004', '8005', '8006'], 'Enter up to 5 ports or ranges.'],
    [['9010-9000'], 'Use ports between 8000 and 12000, without 8443.'],
    [['8400-8500'], 'Use ports between 8000 and 12000, without 8443.'],
    [['8080', '8000-8100'], 'Name each port only once.'],
  ])('should refuse %j as the allowed ports', (texts, message) => {
    expect(allowedPortsError(ports(...texts))).toBe(message);
  });

  it('should refuse a range in the row of a port, and a port in the row of a range', () => {
    const message = 'Enter a port such as 8080 or a port range such as 9000-9010.';
    expect(allowedPortsError([{ kind: 'PORT', text: '9000-9010' }])).toBe(message);
    expect(allowedPortsError([{ kind: 'RANGE', text: '9000' }])).toBe(message);
  });
});
