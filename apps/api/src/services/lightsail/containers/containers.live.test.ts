import { afterAll, expect, it } from 'vitest';
import { describeLive, emulatorHost, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { CertificateSummary } from '../domains/certificates-service.js';
import type {
  ContainerDeployment,
  ContainerServiceDetail,
  ContainerServiceSummary,
} from './container-services-service.js';

const NAME_PREFIX = 'lc-ls-cs';
const BASE = '/api/lightsail';
const POLL_INTERVAL_MS = 200;
const STATE_TIMEOUT_MS = 10_000;

const app = liveApp();
const createdServices: string[] = [];
const createdCertificates: string[] = [];
const createdZones: string[] = [];

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`${BASE}${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function getService(name: string): Promise<ContainerServiceDetail> {
  const response = await send(`/container-services/${name}`);
  expect(response.status).toBe(200);
  return ((await response.json()) as { containerService: ContainerServiceDetail }).containerService;
}

async function waitForState(name: string, state: string): Promise<ContainerServiceDetail> {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  for (;;) {
    const service = await getService(name);
    if (service.state === state || Date.now() > deadline) return service;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function createIssuedCertificate(
  certificateName: string,
  domainName: string,
  subjectAlternativeNames: string[],
): Promise<string> {
  await send('/certificates', 'POST', { certificateName, domainName, subjectAlternativeNames });
  createdCertificates.push(certificateName);
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const { certificates } = (await (await send('/certificates')).json()) as {
      certificates: CertificateSummary[];
    };
    const certificate = certificates.find(({ name }) => name === certificateName);
    if (certificate?.status === 'ISSUED') break;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  return certificateName;
}

async function createService(body: Record<string, unknown>): Promise<ContainerServiceDetail> {
  const response = await send('/container-services', 'POST', body);
  const result = (await response.json()) as { containerService: ContainerServiceDetail };
  expect(response.status, JSON.stringify(result)).toBe(201);
  createdServices.push(result.containerService.name);
  return result.containerService;
}

const firstDeployment = {
  containers: {
    web: {
      image: 'nginx:latest',
      command: ['nginx', '-g', 'daemon off;'],
      environment: { MODE: 'smoke' },
      ports: { '80': 'HTTP', '443': 'HTTPS' },
    },
    cache: { image: 'redis', ports: { '6379': 'TCP' } },
  },
  publicEndpoint: {
    containerName: 'web',
    containerPort: 80,
    healthCheck: { path: '/health', successCodes: '200-299' },
  },
};

describeLive('Lightsail container services against the emulator', () => {
  afterAll(async () => {
    for (const name of createdServices) {
      await send(`/container-services/${name}`, 'DELETE');
    }
    for (const name of createdCertificates) await send(`/certificates/${name}`, 'DELETE');
    for (const name of createdZones) await send(`/domains/${name}`, 'DELETE');
  });

  it('should create a service without a deployment that turns READY', async () => {
    // Arrange
    const serviceName = uniqueName(NAME_PREFIX);

    // Act
    const created = await createService({
      serviceName,
      power: 'micro',
      scale: 1,
      tags: [{ key: 'team', value: 'live' }, { key: 'solo' }],
    });
    const ready = await waitForState(serviceName, 'READY');

    // Assert
    expect(created.state).toBe('PENDING');
    expect(ready).toMatchObject({
      name: serviceName,
      power: 'micro',
      powerId: 'micro-1',
      scale: 1,
      state: 'READY',
      isDisabled: false,
      currentDeployment: null,
      location: { regionName: 'us-east-1', availabilityZone: 'all' },
      privateDomainName: `${serviceName}.service.local`,
      tags: [
        { key: 'team', value: 'live' },
        { key: 'solo', value: null },
      ],
    });
    const serviceUrl = `https://${emulatorHost}/lightsail-container-service/us-east-1/${serviceName}/`;
    expect(ready.url?.startsWith(serviceUrl)).toBe(true);
    expect(ready.principalArn).toContain(`/containers/${serviceName}/`);
  });

  it('should refuse a taken name with 409 and an upper-case name with 400', async () => {
    // Arrange
    const serviceName = uniqueName(NAME_PREFIX);
    await createService({ serviceName, power: 'nano', scale: 1 });

    // Act
    const taken = await send('/container-services', 'POST', {
      serviceName,
      power: 'nano',
      scale: 1,
    });
    const upperCase = await send('/container-services', 'POST', {
      serviceName: serviceName.toUpperCase(),
      power: 'nano',
      scale: 1,
    });

    // Assert
    expect(taken.status).toBe(409);
    expect(upperCase.status).toBe(400);
  });

  it('should attach a certificate, change its domains one by one and detach it', async () => {
    // Arrange
    const serviceName = uniqueName(NAME_PREFIX);
    const zone = `${serviceName}.dev`;
    await createService({ serviceName, power: 'nano', scale: 1 });
    // The emulator issues a certificate only when a DNS zone covers its domains
    await send('/domains', 'POST', { domainName: zone });
    createdZones.push(zone);
    const certificateName = await createIssuedCertificate(serviceName, zone, [`www.${zone}`]);
    await waitForState(serviceName, 'READY');
    const path = `/container-services/${serviceName}`;
    const readDomains = async () => (await waitForState(serviceName, 'READY')).publicDomainNames;

    // Act
    const statuses = [(await send(`${path}/certificates`, 'POST', { certificateName })).status];
    const attached = await readDomains();
    for (const domainName of [zone, `www.${zone}`]) {
      const added = await send(`${path}/domains`, 'POST', { certificateName, domainName });
      statuses.push(added.status);
    }
    const resized = await send(path, 'PATCH', { scale: 2 });
    const assigned = await readDomains();
    const certificatePath = `${path}/certificates/${certificateName}`;
    statuses.push((await send(`${certificatePath}/domains/${zone}`, 'DELETE')).status);
    const outdated = await send(`${certificatePath}/detach`, 'POST', { loaded: [zone] });
    const remaining = await readDomains();
    statuses.push(
      (await send(`${certificatePath}/detach`, 'POST', { loaded: [`www.${zone}`] })).status,
    );
    const detached = await readDomains();

    // Assert
    expect(statuses).toEqual([204, 204, 204, 204, 204]);
    expect([resized.status, outdated.status]).toEqual([204, 409]);
    expect(attached).toEqual([{ certificateName, domainNames: [] }]);
    expect(assigned).toEqual([{ certificateName, domainNames: [zone, `www.${zone}`] }]);
    expect(remaining).toEqual([{ certificateName, domainNames: [`www.${zone}`] }]);
    expect(detached).toEqual([]);
  });

  it('should keep domains that are added together, and give no domain to two services', async () => {
    // Arrange
    const serviceName = uniqueName(NAME_PREFIX);
    const zone = `${serviceName}.dev`;
    const domainNames = [zone, `a.${zone}`, `b.${zone}`, `c.${zone}`];
    await send('/domains', 'POST', { domainName: zone });
    createdZones.push(zone);
    const certificateName = await createIssuedCertificate(serviceName, zone, domainNames.slice(1));
    const paths: string[] = [];
    for (const name of [serviceName, `${serviceName}-b`]) {
      await createService({ serviceName: name, power: 'nano', scale: 1 });
      await waitForState(name, 'READY');
      await send(`/container-services/${name}/certificates`, 'POST', { certificateName });
      paths.push(`/container-services/${name}/domains`);
    }
    const add = async (path: string, domainName: string) =>
      (await send(path, 'POST', { certificateName, domainName })).status;
    const [path = '', otherPath = ''] = paths;

    // Act
    const together = await Promise.all(domainNames.map((domainName) => add(path, domainName)));
    const refused = [await add(path, `d.${zone}`), await add(otherPath, zone)];
    const [assigned] = (await getService(serviceName)).publicDomainNames;

    // Assert
    expect(together).toEqual([204, 204, 204, 204]);
    expect(refused).toEqual([409, 409]);
    expect([...(assigned?.domainNames ?? [])].sort()).toEqual([...domainNames].sort());
  });

  it('should deploy, redeploy, change capacity, disable, enable and delete a service', async () => {
    // Arrange
    const serviceName = uniqueName(NAME_PREFIX);
    await createService({ serviceName, power: 'nano', scale: 2, deployment: firstDeployment });

    // Act
    const running = await waitForState(serviceName, 'RUNNING');

    // Assert
    expect(running.currentDeployment).toMatchObject({
      version: 1,
      state: 'ACTIVE',
      containers: [
        { containerName: 'cache', image: 'redis', ports: [{ port: 6379, protocol: 'TCP' }] },
        {
          containerName: 'web',
          image: 'nginx:latest',
          command: ['nginx', '-g', 'daemon off;'],
          environment: [{ key: 'MODE', value: 'smoke' }],
          ports: [
            { port: 80, protocol: 'HTTP' },
            { port: 443, protocol: 'HTTPS' },
          ],
        },
      ],
      publicEndpoint: {
        containerName: 'web',
        containerPort: 80,
        healthCheck: {
          path: '/health',
          successCodes: '200-299',
          healthyThreshold: 2,
          unhealthyThreshold: 2,
          timeoutSeconds: 2,
          intervalSeconds: 5,
        },
      },
    });

    // Act
    const deployed = await send(`/container-services/${serviceName}/deployments`, 'POST', {
      containers: { web: { image: 'nginx:1.27', ports: { '8080': 'HTTP' } } },
      publicEndpoint: { containerName: 'web', containerPort: 8080 },
      loadedVersion: 1,
    });
    // A form that was opened before that deployment
    const stale = await send(`/container-services/${serviceName}/deployments`, 'POST', {
      containers: { web: { image: 'nginx:1.26' } },
      loadedVersion: 1,
    });
    const redeployed = await waitForState(serviceName, 'RUNNING');
    const deploymentsResponse = await send(`/container-services/${serviceName}/deployments`);
    const { deployments } = (await deploymentsResponse.json()) as {
      deployments: ContainerDeployment[];
    };

    // Assert
    expect(deployed.status).toBe(201);
    expect(stale.status).toBe(409);
    expect(redeployed.currentDeploymentVersion).toBe(2);
    expect(redeployed.currentDeployment?.publicEndpoint?.healthCheck).toMatchObject({
      path: '/',
      successCodes: '200-499',
    });
    expect(deployments.map(({ version, state }) => ({ version, state }))).toEqual([
      { version: 2, state: 'ACTIVE' },
      { version: 1, state: 'INACTIVE' },
    ]);

    // Act
    const resized = await send(`/container-services/${serviceName}`, 'PATCH', {
      power: 'small',
      scale: 3,
    });
    const afterResize = await waitForState(serviceName, 'RUNNING');

    // Assert
    expect(resized.status).toBe(204);
    expect(afterResize).toMatchObject({ power: 'small', powerId: 'small-1', scale: 3 });

    // Act
    const outdated = await send(`/container-services/${serviceName}`, 'PATCH', {
      power: 'micro',
      loaded: { power: 'small', scale: 1 },
    });

    // Assert
    expect(outdated.status).toBe(409);

    // Act
    const disabled = await send(`/container-services/${serviceName}`, 'PATCH', {
      isDisabled: true,
    });
    const afterDisable = await waitForState(serviceName, 'DISABLED');
    await send(`/container-services/${serviceName}`, 'PATCH', { isDisabled: false });
    const afterEnable = await waitForState(serviceName, 'RUNNING');

    // Assert
    expect(disabled.status).toBe(204);
    expect(afterDisable.isDisabled).toBe(true);
    expect(afterEnable.isDisabled).toBe(false);

    // Act
    const listResponse = await send('/container-services');
    const { containerServices } = (await listResponse.json()) as {
      containerServices: ContainerServiceSummary[];
    };
    const deleted = await send(`/container-services/${serviceName}`, 'DELETE');
    const afterDelete = await send(`/container-services/${serviceName}`);

    // Assert
    expect(containerServices.map((service) => service.name)).toContain(serviceName);
    expect(deleted.status).toBe(204);
    expect(afterDelete.status).toBe(404);
  });

  it('should answer 404 for a missing service and its deployments', async () => {
    // Arrange
    const missing = uniqueName(NAME_PREFIX);

    // Act
    const service = await send(`/container-services/${missing}`);
    const deployments = await send(`/container-services/${missing}/deployments`);
    const deleted = await send(`/container-services/${missing}`, 'DELETE');

    // Assert
    expect([service.status, deployments.status, deleted.status]).toEqual([404, 404, 404]);
  });
});
