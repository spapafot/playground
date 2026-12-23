import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { ACMClient, DeleteCertificateCommand } from '@aws-sdk/client-acm';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createTestDomainCertificate } from '../../apigateway/domain-names/test-domain-certificate.js';
import type { ListenerCertificate, ListenerSummary } from './listeners-service.js';

const CERTIFICATE_WAIT = { timeout: 10_000, interval: 250 };
const app = liveApp();
const config = loadConfig();
const getAcm = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'live-taken-ports-acm',
  (base) => new ACMClient(base),
);
const suffix = uniqueName('p').slice(-10);
const names = {
  application: `lc-ec2s-${suffix}-app`,
  gateway: `lc-ec2s-${suffix}-gwy`,
  classic: `lc-ec2s-${suffix}-clb`,
  gatewayGroup: `lc-ec2s-${suffix}-gtg`,
};
const LISTENERS = `/load-balancers/elbv2/${names.application}/listeners`;
const HTTP_LISTENER = {
  protocol: 'HTTP',
  port: 80,
  action: { type: 'fixed-response', statusCode: '200', messageBody: 'ok' },
};
const CLASSIC_LISTENER = { protocol: 'TCP', port: 80, instanceProtocol: 'TCP', instancePort: 80 };

let subnetIds: string[] = [];
let vpcId = '';
let certificateArn = '';

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/ec2${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson<Body>(response: Response, status = 200): Promise<Body> {
  const text = await response.text();
  expect(response.status, text).toBe(status);
  return JSON.parse(text) as Body;
}

async function listenersOf(name: string): Promise<ListenerSummary[]> {
  const response = await send(`/load-balancers/elbv2/${name}/listeners`);
  return (await readJson<{ listeners: ListenerSummary[] }>(response)).listeners;
}

// The emulator answers a repeated create with the listener that exists, as if it were new
describeLive('EC2 listeners on a taken port against the emulator', () => {
  beforeAll(async () => {
    const { subnets } = await readJson<{
      subnets: Array<{ subnetId: string; vpcId: string; defaultForAz: boolean }>;
    }>(await send('/network/subnets'));
    const defaults = subnets.filter((subnet) => subnet.defaultForAz);
    vpcId = defaults[0]?.vpcId ?? '';
    subnetIds = defaults.slice(0, 2).map((subnet) => subnet.subnetId);
    await readJson(
      await send('/load-balancers', 'POST', {
        name: names.application,
        type: 'application',
        subnetIds,
        listeners: [HTTP_LISTENER],
      }),
      201,
    );
  });

  afterAll(async () => {
    await send(`/load-balancers/elbv2/${names.application}`, 'DELETE');
    await send(`/load-balancers/elbv2/${names.gateway}`, 'DELETE');
    await send(`/load-balancers/classic/${names.classic}`, 'DELETE');
    await send(`/target-groups/${names.gatewayGroup}`, 'DELETE');
    if (certificateArn) {
      // A certificate stays in use for a moment after its listener is gone
      await vi.waitFor(
        () => getAcm().send(new DeleteCertificateCommand({ CertificateArn: certificateArn })),
        CERTIFICATE_WAIT,
      );
    }
  });

  it('should answer 409 for the same listener and keep the one that exists', async () => {
    const [existing] = await listenersOf(names.application);

    const again = await send(LISTENERS, 'POST', HTTP_LISTENER);

    expect(await readJson(again, 409)).toMatchObject({
      error: { code: 'DuplicateListenerException', message: expect.stringContaining('port 80') },
    });
    expect(await listenersOf(names.application)).toEqual([existing]);
  });

  it('should refuse to move a listener to a taken port and a certificate it has', async () => {
    const { certificate, privateKey } = createTestDomainCertificate(`${suffix}.example.com`);
    const { listener } = await readJson<{ listener: ListenerSummary }>(
      await send(LISTENERS, 'POST', {
        ...HTTP_LISTENER,
        protocol: 'HTTPS',
        port: 443,
        importedCertificate: { privateKey, certificateBody: certificate },
      }),
      201,
    );
    const certificatesPath = `${LISTENERS}/${listener.listenerId}/certificates`;
    const before = await readJson<{ certificates: ListenerCertificate[] }>(
      await send(certificatesPath),
    );
    certificateArn = before.certificates[0]?.certificateArn ?? '';

    const moved = await send(`${LISTENERS}/${listener.listenerId}`, 'PATCH', { port: 80 });
    const added = await send(certificatesPath, 'POST', { certificateArn });

    expect([moved.status, added.status]).toEqual([409, 409]);
    expect((await listenersOf(names.application)).map(({ port }) => port)).toEqual([80, 443]);
    expect(await readJson(await send(certificatesPath))).toEqual(before);
  });

  it('should answer 409 for a second listener of a Gateway Load Balancer', async () => {
    const { targetGroup } = await readJson<{ targetGroup: { arn: string } }>(
      await send('/target-groups', 'POST', {
        name: names.gatewayGroup,
        targetType: 'instance',
        protocol: 'GENEVE',
        port: 6081,
        vpcId,
      }),
      201,
    );
    const listener = { action: { type: 'forward', targetGroups: [{ arn: targetGroup.arn }] } };
    await readJson(
      await send('/load-balancers', 'POST', {
        name: names.gateway,
        type: 'gateway',
        subnetIds,
        listeners: [listener],
      }),
      201,
    );

    const again = await send(`/load-balancers/elbv2/${names.gateway}/listeners`, 'POST', listener);

    expect(again.status).toBe(409);
    expect(await listenersOf(names.gateway)).toHaveLength(1);
  });

  it('should answer 409 for the same listener of a Classic Load Balancer', async () => {
    await readJson(
      await send('/load-balancers/classic', 'POST', {
        name: names.classic,
        scheme: 'internal',
        subnetIds: subnetIds.slice(0, 1),
        listeners: [CLASSIC_LISTENER],
        healthCheck: {
          target: 'TCP:80',
          interval: 30,
          timeout: 5,
          unhealthyThreshold: 2,
          healthyThreshold: 10,
        },
        attributes: {
          crossZoneLoadBalancing: true,
          connectionDraining: { enabled: false, timeout: 300 },
        },
      }),
      201,
    );
    const path = `/load-balancers/classic/${names.classic}/listeners`;

    const again = await send(path, 'POST', CLASSIC_LISTENER);
    const free = await send(path, 'POST', { ...CLASSIC_LISTENER, port: 81 });

    expect([again.status, free.status]).toEqual([409, 204]);
  });
});
