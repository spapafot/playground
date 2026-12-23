import { describe, expect, it } from 'vitest';

import {
  DEFAULT_SERVICE_CONNECT,
  fromServiceConnect,
  hasServiceConnectErrors,
  resolveServiceConnect,
  toNamedPorts,
  toServiceConnectInput,
  validateServiceConnect,
  type EndpointValues,
  type ServiceConnectValues,
} from './service-connect-model';

const PORTS = [
  { name: 'http', containerPort: 80 },
  { name: 'admin', containerPort: 81 },
];

function endpoint(values: Partial<EndpointValues> = {}): EndpointValues {
  return { portName: 'http', discoveryName: '', dnsName: '', port: '80', ...values };
}

function server(endpoints: EndpointValues[], namespace = 'shop'): ServiceConnectValues {
  return { enabled: true, mode: 'server', namespace, endpoints };
}

describe('service-connect-model', () => {
  describe('toNamedPorts', () => {
    it('should leave out the ports without a name', () => {
      const ports = toNamedPorts([
        { name: 'web', portMappings: [{ name: 'http', containerPort: 80 }, { containerPort: 81 }] },
        { name: 'sidecar' },
      ]);

      expect(ports).toEqual([{ name: 'http', containerPort: 80 }]);
    });
  });

  describe('resolveServiceConnect', () => {
    it("should start with the cluster's namespace and the first named port", () => {
      // Act
      const values = resolveServiceConnect(DEFAULT_SERVICE_CONNECT, {
        defaultNamespace: 'shop',
        ports: PORTS,
      });

      // Assert
      expect(values).toMatchObject({ namespace: 'shop', endpoints: [endpoint()] });
    });

    it('should keep a namespace that the user has emptied', () => {
      const values = resolveServiceConnect(
        { ...DEFAULT_SERVICE_CONNECT, namespace: '' },
        { defaultNamespace: 'shop', ports: PORTS },
      );

      expect(values.namespace).toBe('');
    });
  });

  describe('validateServiceConnect', () => {
    it('should ask for a namespace and for a port mapping', () => {
      expect(validateServiceConnect(server([], ' '), PORTS)).toEqual({
        namespace: 'Choose or enter a namespace.',
        endpoints: 'Add at least one port mapping.',
        rows: [],
      });
    });

    it.each([
      ['a port the task definition does not have', endpoint({ portName: 'gone' }), 'portName'],
      ['an upper case discovery name', endpoint({ discoveryName: 'Web' }), 'discoveryName'],
      ['a DNS name that starts with a hyphen', endpoint({ dnsName: '-web' }), 'dnsName'],
      ['a port above 65535', endpoint({ port: '65536' }), 'port'],
      ['a port that is no number', endpoint({ port: '' }), 'port'],
    ] as const)('should refuse %s', (_case, row, field) => {
      expect(validateServiceConnect(server([row]), PORTS).rows[0]?.[field]).toBeDefined();
    });

    it('should refuse a port that is listed twice', () => {
      const errors = validateServiceConnect(server([endpoint(), endpoint({ port: '90' })]), PORTS);

      expect(errors.rows[1]?.portName).toBe('This port is already in the list.');
    });

    it('should refuse two rows that other services would call by the same name and port', () => {
      // Arrange
      const rows = [
        endpoint({ dnsName: 'web' }),
        endpoint({ portName: 'admin', discoveryName: 'web' }),
      ];

      // Act
      const errors = validateServiceConnect(server(rows), PORTS);

      // Assert
      expect(errors.rows[1]?.port).toBe('Another row has this DNS name and port.');
    });

    it('should not check the port mappings of a client-only service', () => {
      const values = { ...server([endpoint({ port: '' })]), mode: 'client' as const };

      expect(hasServiceConnectErrors(validateServiceConnect(values, []))).toBe(false);
    });
  });

  it('should send back what it read from a service', () => {
    // Arrange
    const settings = {
      namespace: 'shop',
      endpoints: [{ portName: 'http', discoveryName: 'web', dnsName: null, port: 8080 }],
    };

    // Act
    const values = resolveServiceConnect(fromServiceConnect(settings), {
      defaultNamespace: null,
      ports: PORTS,
    });

    // Assert
    expect(toServiceConnectInput(values)).toEqual({
      namespace: 'shop',
      endpoints: [{ portName: 'http', discoveryName: 'web', dnsName: undefined, port: 8080 }],
    });
  });
});
