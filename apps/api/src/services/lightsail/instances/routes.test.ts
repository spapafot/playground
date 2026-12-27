import {
  AllocateStaticIpCommand,
  CreateInstanceSnapshotCommand,
  CreateKeyPairCommand,
  DeleteInstanceCommand,
  GetInstanceAccessDetailsCommand,
  GetInstanceCommand,
  GetInstancePortStatesCommand,
  GetInstanceSnapshotCommand,
  GetStaticIpCommand,
  LightsailClient,
  PutInstancePublicPortsCommand,
  RebootInstanceCommand,
  ReleaseStaticIpCommand,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestLightsailContext,
  lightsailError,
  withApiErrors,
} from '../lightsail-test-context.js';
import { createInstancesRoutes } from './routes.js';

const lightsailMock = mockClient(LightsailClient);
const PEM = '-----BEGIN RSA PRIVATE KEY-----\nMIIEpAIB\n-----END RSA PRIVATE KEY-----';

function routes() {
  return withApiErrors(createInstancesRoutes(createTestLightsailContext()));
}

beforeEach(() => {
  lightsailMock.reset();
});

describe('Lightsail instance routes', () => {
  describe('POST /instances', () => {
    it.each([
      [
        'both a blueprint and a snapshot',
        { blueprintId: 'ubuntu_24_04', instanceSnapshotName: 'lc-snap' },
      ],
      ['neither a blueprint nor a snapshot', {}],
      [
        'a snapshot time that is not a whole hour',
        { blueprintId: 'ubuntu_24_04', snapshotTimeOfDay: '06:30' },
      ],
      [
        'repeated instance names',
        { blueprintId: 'ubuntu_24_04', instanceNames: ['web-1', 'web-1'] },
      ],
      ['a name with a space', { blueprintId: 'ubuntu_24_04', instanceNames: ['Ubuntu 24 04-1'] }],
    ])('should refuse %s', async (_label, overrides) => {
      // Act
      const response = await callRoute(routes(), '/instances', 'POST', {
        instanceNames: ['lc-ls-inst-web-1'],
        availabilityZone: 'us-east-1a',
        bundleId: 'nano_3_0',
        ...overrides,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    });
  });

  it('should answer 404 for a missing instance', async () => {
    // Arrange
    lightsailMock
      .on(GetInstanceCommand)
      .rejects(lightsailError('NotFoundException', 'The specified resource lc-x does not exist'));

    // Act
    const response = await callRoute(routes(), '/instances/lc-x');

    // Assert
    expect(response.status).toBe(404);
  });

  it('should answer 409 with the emulator message when a stopped instance is rebooted', async () => {
    // Arrange
    const message =
      'The instance lc-x is stopped: an instance can be rebooted only while it is running';
    lightsailMock
      .on(RebootInstanceCommand)
      .rejects(lightsailError('OperationFailureException', message));

    // Act
    const response = await callRoute(routes(), '/instances/lc-x/reboot', 'POST');

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'OperationFailureException', message } },
    });
  });

  it('should delete the instance with its add-ons when asked', async () => {
    // Arrange
    lightsailMock.on(DeleteInstanceCommand).resolves({});

    // Act
    const response = await callRoute(routes(), '/instances/lc-x?forceDeleteAddOns=true', 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(lightsailMock.commandCalls(DeleteInstanceCommand)[0]?.args[0].input).toEqual({
      instanceName: 'lc-x',
      forceDeleteAddOns: true,
    });
  });

  it('should never answer the temporary private key of the access details', async () => {
    // Arrange
    lightsailMock.on(GetInstanceAccessDetailsCommand).resolves({
      accessDetails: {
        ipAddress: '198.18.0.19',
        username: 'ubuntu',
        privateKey: PEM,
        certKey: 'c',
      },
    });

    // Act
    const response = await callRoute(routes(), '/instances/lc-x/access-details');

    // Assert
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      accessDetails: { ipAddress: '198.18.0.19', username: 'ubuntu' },
    });
    expect(JSON.stringify(response.body)).not.toContain('PRIVATE KEY');
  });

  describe('PUT /instances/:name/ports', () => {
    beforeEach(() => {
      lightsailMock
        .on(GetInstanceCommand)
        .resolves({ instance: { name: 'lc-x', ipAddressType: 'dualstack' } });
    });

    const rule = (port: number, cidrs: string[]) => ({
      protocol: 'tcp' as const,
      fromPort: port,
      toPort: port,
      cidrs,
      ipv6Cidrs: [],
      cidrListAliases: [],
    });

    it('should replace the rules with IPv4 and IPv6 sources', async () => {
      // Arrange
      lightsailMock.on(PutInstancePublicPortsCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/instances/lc-x/ports', 'PUT', {
        ports: [
          { protocol: 'tcp', fromPort: 22, toPort: 22, cidrs: ['10.0.0.0/8'] },
          { protocol: 'icmpv6', fromPort: -1, toPort: -1, ipv6Cidrs: ['::/0'] },
        ],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(lightsailMock.commandCalls(PutInstancePublicPortsCommand)[0]?.args[0].input).toEqual({
        instanceName: 'lc-x',
        portInfos: [
          { protocol: 'tcp', fromPort: 22, toPort: 22, cidrs: ['10.0.0.0/8'], ipv6Cidrs: [] },
          { protocol: 'icmpv6', fromPort: -1, toPort: -1, cidrs: [], ipv6Cidrs: ['::/0'] },
        ],
      });
    });

    it('should apply only the change of the user to the rules as they are now', async () => {
      // Arrange
      // Meanwhile 80 lost its restriction, 443 was opened and 22 got another address
      lightsailMock.on(GetInstancePortStatesCommand).resolves({
        portStates: [
          { ...rule(22, ['10.0.0.0/8', '10.1.0.0/16']), cidrListAliases: ['lightsail-connect'] },
          rule(80, ['0.0.0.0/0']),
          rule(443, ['0.0.0.0/0']),
        ],
      });
      lightsailMock.on(PutInstancePublicPortsCommand).resolves({});

      // Act: the user opened 2222
      const response = await callRoute(routes(), '/instances/lc-x/ports', 'PUT', {
        loaded: [rule(22, ['10.0.0.0/8']), rule(80, ['10.0.0.0/8'])],
        ports: [rule(22, ['10.0.0.0/8']), rule(80, ['10.0.0.0/8']), rule(2222, ['10.0.0.0/8'])],
      });

      // Assert
      expect(response.status).toBe(204);
      const [call] = lightsailMock.commandCalls(PutInstancePublicPortsCommand);
      expect(call?.args[0].input.portInfos).toEqual([
        { ...rule(22, ['10.0.0.0/8', '10.1.0.0/16']), cidrListAliases: ['lightsail-connect'] },
        { ...rule(80, ['0.0.0.0/0']), cidrListAliases: undefined },
        { ...rule(443, ['0.0.0.0/0']), cidrListAliases: undefined },
        { ...rule(2222, ['10.0.0.0/8']), cidrListAliases: undefined },
      ]);
    });

    it.each([
      ['ipv4', { ...rule(22, ['10.0.0.0/8']), cidrListAliases: ['lightsail-connect'] }],
      ['ipv6', { ...rule(22, []), ipv6Cidrs: ['::/0'], cidrListAliases: undefined }],
    ] as const)(
      'should leave out the stored sources that an instance with %s only has no address for',
      async (ipAddressType, keptRule) => {
        // Arrange
        const both = {
          ...rule(22, ['10.0.0.0/8']),
          ipv6Cidrs: ['::/0'],
          cidrListAliases: ['lightsail-connect'],
        };
        lightsailMock
          .on(GetInstanceCommand)
          .resolves({ instance: { name: 'lc-x', ipAddressType } });
        lightsailMock.on(GetInstancePortStatesCommand).resolves({ portStates: [both] });
        lightsailMock.on(PutInstancePublicPortsCommand).resolves({});
        const added =
          ipAddressType === 'ipv4'
            ? rule(443, ['192.0.2.0/24'])
            : { ...rule(443, []), ipv6Cidrs: ['2001:db8::/32'] };

        // Act
        const response = await callRoute(routes(), '/instances/lc-x/ports', 'PUT', {
          loaded: [both],
          ports: [both, added],
        });

        // Assert
        expect(response.status).toBe(204);
        const [call] = lightsailMock.commandCalls(PutInstancePublicPortsCommand);
        expect(call?.args[0].input.portInfos).toEqual([
          keptRule,
          { ...added, cidrListAliases: undefined },
        ]);
      },
    );

    it.each([
      ['was closed', []],
      ['has other sources', [rule(22, ['192.0.2.0/24'])]],
    ])('should refuse to move the port of a rule that %s elsewhere', async (_label, portStates) => {
      // Arrange
      lightsailMock.on(GetInstancePortStatesCommand).resolves({ portStates });

      // Act
      const response = await callRoute(routes(), '/instances/lc-x/ports', 'PUT', {
        loaded: [rule(22, ['10.0.0.0/8'])],
        ports: [rule(2222, ['10.0.0.0/8'])],
      });

      // Assert
      expect(response.status).toBe(409);
      expect(lightsailMock.commandCalls(PutInstancePublicPortsCommand)).toHaveLength(0);
    });

    it.each([
      [
        'a reversed port range',
        { protocol: 'tcp', fromPort: 90, toPort: 80, cidrs: ['0.0.0.0/0'] },
      ],
      ['an invalid CIDR', { protocol: 'tcp', fromPort: 80, toPort: 80, cidrs: ['10.0.0.0/40'] }],
      ['a rule without sources', { protocol: 'udp', fromPort: 53, toPort: 53 }],
      [
        'IPv6 sources on an ICMP rule',
        { protocol: 'icmp', fromPort: 8, toPort: -1, ipv6Cidrs: ['::/0'] },
      ],
    ])('should refuse %s', async (_label, rule) => {
      // Act
      const response = await callRoute(routes(), '/instances/lc-x/ports', 'PUT', { ports: [rule] });

      // Assert
      expect(response.status).toBe(400);
      expect(lightsailMock.commandCalls(PutInstancePublicPortsCommand)).toHaveLength(0);
    });
  });

  it('should create a snapshot of the instance and answer it with 201', async () => {
    // Arrange
    lightsailMock.on(CreateInstanceSnapshotCommand).resolves({});
    lightsailMock.on(GetInstanceSnapshotCommand).resolves({
      instanceSnapshot: { name: 'lc-snap', state: 'pending', fromInstanceName: 'lc-x' },
    });

    // Act
    const response = await callRoute(routes(), '/instances/lc-x/snapshots', 'POST', {
      snapshotName: 'lc-snap',
      tags: [{ key: 'env', value: 'dev' }],
    });

    // Assert
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      instanceSnapshot: { name: 'lc-snap', state: 'pending', fromInstanceName: 'lc-x' },
    });
    expect(lightsailMock.commandCalls(CreateInstanceSnapshotCommand)[0]?.args[0].input).toEqual({
      instanceName: 'lc-x',
      instanceSnapshotName: 'lc-snap',
      tags: [{ key: 'env', value: 'dev' }],
    });
  });
});

describe('Lightsail key pair routes', () => {
  it('should create a key pair and answer its private key once', async () => {
    // Arrange
    lightsailMock.on(CreateKeyPairCommand).resolves({
      keyPair: { name: 'lc-ls-inst-key', fingerprint: 'e8:b2' },
      publicKeyBase64: 'AAAAB3',
      privateKeyBase64: PEM,
    });

    // Act
    const response = await callRoute(routes(), '/key-pairs', 'POST', {
      keyPairName: 'lc-ls-inst-key',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      keyPair: { name: 'lc-ls-inst-key', fingerprint: 'e8:b2', isDefault: false },
      privateKey: PEM,
    });
  });

  it('should answer 409 for a taken key pair name', async () => {
    // Arrange
    lightsailMock
      .on(CreateKeyPairCommand)
      .rejects(lightsailError('InvalidInputException', 'Some names are already in use: lc-key'));

    // Act
    const response = await callRoute(routes(), '/key-pairs', 'POST', { keyPairName: 'lc-key' });

    // Assert
    expect(response.status).toBe(409);
  });
});

describe('Lightsail static IP routes', () => {
  it('should allocate a static IP and answer it with 201', async () => {
    // Arrange
    lightsailMock.on(AllocateStaticIpCommand).resolves({});
    lightsailMock.on(GetStaticIpCommand).resolves({
      staticIp: { name: 'lc-ip', ipAddress: '198.18.0.20', isAttached: false },
    });

    // Act
    const response = await callRoute(routes(), '/static-ips', 'POST', { staticIpName: 'lc-ip' });

    // Assert
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      staticIp: { name: 'lc-ip', ipAddress: '198.18.0.20', isAttached: false, attachedTo: null },
    });
  });

  it('should refuse to release an attached static IP with 409', async () => {
    // Arrange
    lightsailMock.on(GetStaticIpCommand).resolves({
      staticIp: { name: 'lc-ip', isAttached: true, attachedTo: 'lc-x' },
    });

    // Act
    const response = await callRoute(routes(), '/static-ips/lc-ip', 'DELETE');

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: {
        error: {
          code: 'OperationFailureException',
          message: 'The static IP lc-ip is attached to lc-x. Detach it before you delete it.',
        },
      },
    });
    expect(lightsailMock.commandCalls(ReleaseStaticIpCommand)).toHaveLength(0);
  });

  it('should release a detached static IP', async () => {
    // Arrange
    lightsailMock
      .on(GetStaticIpCommand)
      .resolves({ staticIp: { name: 'lc-ip', isAttached: false } });
    lightsailMock.on(ReleaseStaticIpCommand).resolves({});

    // Act
    const response = await callRoute(routes(), '/static-ips/lc-ip', 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(lightsailMock.commandCalls(ReleaseStaticIpCommand)).toHaveLength(1);
  });
});
