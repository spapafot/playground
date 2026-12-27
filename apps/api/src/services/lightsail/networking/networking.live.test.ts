import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { DistributionCacheReset, DistributionSummary } from './distributions-service.js';
import type {
  LoadBalancerSummary,
  LoadBalancerTlsCertificate,
  LoadBalancerTlsPolicy,
} from './load-balancers-service.js';

const NAME_PREFIX = 'lc-ls-net';
const BASE = '/api/lightsail';
const POLL_INTERVAL_MS = 200;
const STATE_TIMEOUT_MS = 10_000;

const app = liveApp();
const created = {
  instances: [] as string[],
  loadBalancers: [] as string[],
  distributions: [] as string[],
};

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`${BASE}${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson<Body>(response: Response, status: number): Promise<Body> {
  const body = (await response.json()) as Body;
  expect(response.status, JSON.stringify(body)).toBe(status);
  return body;
}

async function waitFor<Item>(
  load: () => Promise<Item>,
  isDone: (item: Item) => boolean,
): Promise<Item> {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  for (;;) {
    const item = await load();
    if (isDone(item) || Date.now() > deadline) return item;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function getLoadBalancer(name: string): Promise<LoadBalancerSummary> {
  const response = await send(`/load-balancers/${name}`);
  return (await readJson<{ loadBalancer: LoadBalancerSummary }>(response, 200)).loadBalancer;
}

async function listCertificates(name: string): Promise<LoadBalancerTlsCertificate[]> {
  const response = await send(`/load-balancers/${name}/certificates`);
  return (await readJson<{ certificates: LoadBalancerTlsCertificate[] }>(response, 200))
    .certificates;
}

async function getDistribution(name: string): Promise<DistributionSummary> {
  const response = await send(`/distributions/${name}`);
  return (await readJson<{ distribution: DistributionSummary }>(response, 200)).distribution;
}

let instanceName = '';

describeLive('Lightsail networking against the emulator', () => {
  beforeAll(async () => {
    instanceName = uniqueName(NAME_PREFIX);
    const response = await send('/instances', 'POST', {
      instanceNames: [instanceName],
      availabilityZone: 'us-east-1a',
      blueprintId: 'ubuntu_24_04',
      bundleId: 'nano_3_0',
    });
    await readJson(response, 201);
    created.instances.push(instanceName);
  });

  afterAll(async () => {
    for (const name of created.distributions) await send(`/distributions/${name}`, 'DELETE');
    for (const name of created.loadBalancers) await send(`/load-balancers/${name}`, 'DELETE');
    for (const name of created.instances) await send(`/instances/${name}`, 'DELETE');
  });

  it('should create a load balancer, attach a target, add HTTPS and change its attributes', async () => {
    // Arrange
    const loadBalancerName = uniqueName(NAME_PREFIX);
    const certificateName = `${loadBalancerName}-cert`;

    // Act
    const createResponse = await send('/load-balancers', 'POST', {
      loadBalancerName,
      instancePort: 8080,
      healthCheckPath: '/health',
      tags: [{ key: 'team', value: 'live' }, { key: 'solo' }],
    });
    const { loadBalancer: provisioning } = await readJson<{ loadBalancer: LoadBalancerSummary }>(
      createResponse,
      201,
    );
    created.loadBalancers.push(loadBalancerName);
    const active = await waitFor(
      () => getLoadBalancer(loadBalancerName),
      (loadBalancer) => loadBalancer.state === 'active',
    );

    // Assert
    expect(provisioning.state).toBe('provisioning');
    expect(active).toMatchObject({
      state: 'active',
      protocol: 'HTTP',
      publicPorts: [80],
      instancePort: 8080,
      healthCheckPath: '/health',
      location: { regionName: 'us-east-1', availabilityZone: 'all' },
      configurationOptions: { sessionStickinessEnabled: false, cookieDurationSeconds: 86_400 },
      httpsRedirectionEnabled: false,
      tlsPolicyName: 'TLS-2016-08',
      tags: [
        { key: 'team', value: 'live' },
        { key: 'solo', value: null },
      ],
    });
    expect(active.dnsName).toMatch(
      new RegExp(`^${loadBalancerName}-[0-9a-f]+\\.us-east-1\\.lb\\.lightsail\\.local$`),
    );

    // Act
    const attached = await send(`/load-balancers/${loadBalancerName}/instances`, 'POST', {
      instanceNames: [instanceName],
    });
    const ipv6Off = await send(`/load-balancers/${loadBalancerName}/ip-address-type`, 'PUT', {
      ipAddressType: 'ipv4',
    });
    const withTarget = await waitFor(
      () => getLoadBalancer(loadBalancerName),
      (loadBalancer) => loadBalancer.instanceHealthSummary.length > 0,
    );

    // Assert
    expect([attached.status, ipv6Off.status]).toEqual([204, 204]);
    expect(withTarget.ipAddressType).toBe('ipv4');
    expect(withTarget.instanceHealthSummary).toEqual([
      { instanceName, health: 'initial', reason: 'Lb.RegistrationInProgress' },
    ]);

    // Act
    const certificateResponse = await send(
      `/load-balancers/${loadBalancerName}/certificates`,
      'POST',
      {
        certificateName,
        domainName: 'www.example.com',
        alternativeNames: ['example.com'],
      },
    );
    const { certificate: requested } = await readJson<{ certificate: LoadBalancerTlsCertificate }>(
      certificateResponse,
      201,
    );
    const tooEarly = await send(
      `/load-balancers/${loadBalancerName}/certificates/${certificateName}/attach`,
      'POST',
    );
    const issued = await waitFor(
      () => listCertificates(loadBalancerName),
      (certificates) => certificates.every((certificate) => certificate.status === 'ISSUED'),
    );
    const attachCertificate = await send(
      `/load-balancers/${loadBalancerName}/certificates/${certificateName}/attach`,
      'POST',
    );
    const withHttps = await waitFor(
      () => getLoadBalancer(loadBalancerName),
      (loadBalancer) => loadBalancer.protocol === 'HTTP_HTTPS',
    );

    // Assert
    expect(requested).toMatchObject({ name: certificateName, status: 'PENDING_VALIDATION' });
    expect(tooEarly.status).toBe(409);
    expect(issued[0]).toMatchObject({
      name: certificateName,
      domainName: 'www.example.com',
      subjectAlternativeNames: ['www.example.com', 'example.com'],
    });
    expect(issued[0]?.domainValidationRecords.map((record) => record.validationStatus)).toEqual([
      'SUCCESS',
      'SUCCESS',
    ]);
    expect(attachCertificate.status).toBe(204);
    expect(withHttps.publicPorts).toEqual([80, 443]);
    expect(withHttps.tlsCertificateSummaries).toEqual([
      { name: certificateName, isAttached: true },
    ]);

    // Act
    const attributes = await send(`/load-balancers/${loadBalancerName}/attributes`, 'PATCH', {
      healthCheckPath: '/ping',
      sessionStickinessEnabled: true,
      cookieDurationSeconds: 3600,
      httpsRedirectionEnabled: true,
      tlsPolicyName: 'TLS-FS-1-2-Res-2019-08',
    });
    const changed = await getLoadBalancer(loadBalancerName);
    const outdated = await send(`/load-balancers/${loadBalancerName}/attributes`, 'PATCH', {
      cookieDurationSeconds: 60,
      loaded: { sessionStickinessEnabled: false, cookieDurationSeconds: 3600 },
    });

    // Assert
    expect(attributes.status).toBe(204);
    expect(outdated.status).toBe(409);
    expect(changed).toMatchObject({
      healthCheckPath: '/ping',
      configurationOptions: { sessionStickinessEnabled: true, cookieDurationSeconds: 3600 },
      httpsRedirectionEnabled: true,
      tlsPolicyName: 'TLS-FS-1-2-Res-2019-08',
    });

    // Act
    const deleteWithoutForce = await send(
      `/load-balancers/${loadBalancerName}/certificates/${certificateName}`,
      'DELETE',
    );
    const deleteWithForce = await send(
      `/load-balancers/${loadBalancerName}/certificates/${certificateName}?force=true`,
      'DELETE',
    );
    const detached = await send(
      `/load-balancers/${loadBalancerName}/instances/${instanceName}`,
      'DELETE',
    );
    const afterDetach = await waitFor(
      () => getLoadBalancer(loadBalancerName),
      (loadBalancer) => loadBalancer.instanceHealthSummary.length === 0,
    );

    // Assert
    expect(deleteWithoutForce.status).toBe(409);
    expect(deleteWithForce.status).toBe(204);
    expect(await listCertificates(loadBalancerName)).toEqual([]);
    expect(detached.status).toBe(204);
    expect(afterDetach.instanceHealthSummary).toEqual([]);

    // Act
    const deleted = await send(`/load-balancers/${loadBalancerName}`, 'DELETE');
    const afterDelete = await send(`/load-balancers/${loadBalancerName}`);

    // Assert
    expect(deleted.status).toBe(204);
    expect(afterDelete.status).toBe(404);
  });

  it('should list the TLS policies with TLS-2016-08 as the default', async () => {
    // Act
    const response = await send('/load-balancer-tls-policies');
    const { tlsPolicies } = await readJson<{ tlsPolicies: LoadBalancerTlsPolicy[] }>(response, 200);

    // Assert
    expect(tlsPolicies.map(({ name, isDefault }) => ({ name, isDefault }))).toEqual([
      { name: 'TLS-2016-08', isDefault: true },
      { name: 'TLS-FS-1-2-Res-2019-08', isDefault: false },
    ]);
  });

  it('should refuse a taken load balancer name with 409', async () => {
    // Arrange
    const loadBalancerName = uniqueName(NAME_PREFIX);
    await readJson(
      await send('/load-balancers', 'POST', { loadBalancerName, instancePort: 80 }),
      201,
    );
    created.loadBalancers.push(loadBalancerName);

    // Act
    const taken = await send('/load-balancers', 'POST', { loadBalancerName, instancePort: 80 });

    // Assert
    expect(taken.status).toBe(409);
  });

  it('should create a distribution, change its caching, reset its cache, disable it and delete it', async () => {
    // Arrange
    const distributionName = uniqueName(NAME_PREFIX);

    // Act
    const createResponse = await send('/distributions', 'POST', {
      distributionName,
      origin: { name: instanceName, regionName: 'us-east-1', protocolPolicy: 'http-only' },
      defaultCacheBehavior: { behavior: 'cache' },
      cacheBehaviorSettings: {
        defaultTTL: 86_400,
        minimumTTL: 0,
        maximumTTL: 31_536_000,
        allowedHTTPMethods: 'GET,HEAD',
        cachedHTTPMethods: 'GET,HEAD',
        forwardedCookies: { option: 'none' },
        forwardedHeaders: { option: 'none' },
        forwardedQueryStrings: { option: false },
      },
      cacheBehaviors: [{ path: 'api/*', behavior: 'dont-cache' }],
      bundleId: 'small_1_0',
      ipAddressType: 'ipv4',
      tags: [{ key: 'team', value: 'live' }],
    });
    const { distribution: inProgress } = await readJson<{ distribution: DistributionSummary }>(
      createResponse,
      201,
    );
    created.distributions.push(distributionName);
    const deployed = await waitFor(
      () => getDistribution(distributionName),
      (distribution) => distribution.status === 'Deployed',
    );

    // Assert
    expect(inProgress.status).toBe('InProgress');
    expect(deployed).toMatchObject({
      status: 'Deployed',
      isEnabled: true,
      bundleId: 'small_1_0',
      ableToUpdateBundle: true,
      origin: {
        name: instanceName,
        resourceType: 'Instance',
        regionName: 'us-east-1',
        protocolPolicy: 'http-only',
      },
      defaultCacheBehavior: { behavior: 'cache' },
      cacheBehaviors: [{ path: 'api/*', behavior: 'dont-cache' }],
      ipAddressType: 'ipv4',
      certificateName: null,
      alternativeDomainNames: [],
      tags: [{ key: 'team', value: 'live' }],
    });
    expect(deployed.domainName).toMatch(/^[0-9a-z]+\.cdn\.lightsail\.local$/);

    // Act
    const updated = await send(`/distributions/${distributionName}`, 'PATCH', {
      defaultCacheBehavior: { behavior: 'dont-cache' },
      cacheBehaviors: [{ path: 'images/*', behavior: 'cache' }],
    });
    const afterUpdate = await waitFor(
      () => getDistribution(distributionName),
      (distribution) => distribution.status === 'Deployed',
    );

    // Assert
    expect(updated.status).toBe(204);
    expect(afterUpdate).toMatchObject({
      defaultCacheBehavior: { behavior: 'dont-cache' },
      cacheBehaviors: [{ path: 'images/*', behavior: 'cache' }],
    });

    // Act
    const partial = await send(`/distributions/${distributionName}`, 'PATCH', {
      cacheBehaviorSettings: { defaultTTL: 60 },
      loaded: afterUpdate,
    });
    const afterPartial = await waitFor(
      () => getDistribution(distributionName),
      (distribution) => distribution.status === 'Deployed',
    );
    const stale = await send(`/distributions/${distributionName}`, 'PATCH', {
      cacheBehaviorSettings: { defaultTTL: 90 },
      loaded: afterUpdate,
    });
    const staleOverride = await send(`/distributions/${distributionName}`, 'PATCH', {
      cacheBehaviors: [],
      loaded: { ...afterPartial, defaultCacheBehavior: { behavior: 'cache' } },
    });

    // Assert
    expect(partial.status).toBe(204);
    expect(afterPartial.cacheBehaviorSettings).toEqual({
      ...afterUpdate.cacheBehaviorSettings,
      defaultTTL: 60,
    });
    expect(afterPartial.cacheBehaviors).toEqual(afterUpdate.cacheBehaviors);
    expect(stale.status).toBe(409);
    expect(staleOverride.status).toBe(409);

    // Act
    const httpsOrigin = await send(`/distributions/${distributionName}`, 'PATCH', {
      origin: { name: instanceName, protocolPolicy: 'https-only' },
      loaded: { origin: afterPartial.origin },
    });
    const afterOrigin = await waitFor(
      () => getDistribution(distributionName),
      (distribution) => distribution.status === 'Deployed',
    );

    // Assert
    expect(httpsOrigin.status).toBe(204);
    expect(afterOrigin.origin).toEqual({ ...afterPartial.origin, protocolPolicy: 'https-only' });

    // Act
    const noReset = await send(`/distributions/${distributionName}/cache-reset`);
    const reset = await send(`/distributions/${distributionName}/cache-reset`, 'POST');
    const completed = await waitFor(
      async () =>
        (
          await readJson<{ cacheReset: DistributionCacheReset | null }>(
            await send(`/distributions/${distributionName}/cache-reset`),
            200,
          )
        ).cacheReset,
      (cacheReset) => cacheReset?.status === 'Completed',
    );

    // Assert
    expect(await noReset.json()).toEqual({ cacheReset: null });
    expect(reset.status).toBe(201);
    expect(completed?.status).toBe('Completed');

    // Act
    const planChange = await send(`/distributions/${distributionName}/bundle`, 'PUT', {
      bundleId: 'medium_1_0',
    });
    const secondPlanChange = await send(`/distributions/${distributionName}/bundle`, 'PUT', {
      bundleId: 'large_1_0',
    });
    const afterPlan = await getDistribution(distributionName);

    // Assert
    expect(planChange.status).toBe(204);
    expect(secondPlanChange.status).toBe(409);
    expect(afterPlan).toMatchObject({ bundleId: 'medium_1_0', ableToUpdateBundle: false });

    // Act
    const missingCertificate = await send(
      `/distributions/${distributionName}/certificate`,
      'POST',
      {
        certificateName: uniqueName(NAME_PREFIX),
      },
    );
    const disabled = await send(`/distributions/${distributionName}`, 'PATCH', {
      isEnabled: false,
    });
    const ipv6On = await send(`/distributions/${distributionName}/ip-address-type`, 'PUT', {
      ipAddressType: 'dualstack',
    });
    const afterDisable = await waitFor(
      () => getDistribution(distributionName),
      (distribution) => distribution.status === 'Deployed',
    );

    // Assert
    expect(missingCertificate.status).toBe(404);
    expect(disabled.status).toBe(204);
    expect(ipv6On.status).toBe(204);
    expect(afterDisable).toMatchObject({ isEnabled: false, ipAddressType: 'dualstack' });

    // Act
    const deleted = await send(`/distributions/${distributionName}`, 'DELETE');
    const afterDelete = await send(`/distributions/${distributionName}`);

    // Assert
    expect(deleted.status).toBe(204);
    expect(afterDelete.status).toBe(404);
  });

  it('should change the hosting settings of a bucket origin and keep them with other saves', async () => {
    // Arrange
    const bucketName = uniqueName(NAME_PREFIX);
    const distributionName = uniqueName(NAME_PREFIX);
    const path = `/distributions/${distributionName}`;
    await send('/buckets', 'POST', { bucketName, bundleId: 'small_1_0' });
    await send('/distributions', 'POST', {
      distributionName,
      origin: { name: bucketName },
      defaultCacheBehavior: { behavior: 'cache' },
      bundleId: 'small_1_0',
    });
    const page = {
      errorCode: 404,
      minimumTtl: 60,
      responsePagePath: '/404.html',
      responseCode: '404',
    };

    // Act
    const statuses = [
      await send(`${path}/private-origin-access`, 'PUT', {
        isEnabled: true,
        loaded: { originName: bucketName },
      }),
      await send(`${path}/error-responses/404`, 'PUT', { errorResponse: page, loaded: null }),
      await send(`${path}/error-responses/403`, 'PUT', {
        errorResponse: { errorCode: 403, minimumTtl: 0 },
        loaded: null,
      }),
      await send(path, 'PATCH', { isEnabled: false }),
    ].map((response) => response.status);
    const withPrivateAccess = await getDistribution(distributionName);
    const stale = await send(`${path}/error-responses/404`, 'PUT', {
      errorResponse: page,
      loaded: null,
    });
    const toInstance = await send(path, 'PATCH', {
      origin: { name: instanceName, protocolPolicy: 'http-only' },
      isPrivateAccessEnabled: false,
      loaded: { origin: withPrivateAccess.origin },
    });
    const changed = await getDistribution(distributionName);
    await send(`${path}/error-responses/404`, 'DELETE');
    const afterDelete = await getDistribution(distributionName);
    await send(path, 'DELETE');
    await send(`/buckets/${bucketName}?force=true`, 'DELETE');

    // Assert
    const defaultPage = {
      errorCode: 403,
      minimumTtl: 0,
      responsePagePath: null,
      responseCode: null,
    };
    expect(statuses).toEqual([204, 204, 204, 204]);
    expect(stale.status).toBe(409);
    expect(withPrivateAccess.origin?.isPrivateAccessEnabled).toBe(true);
    expect(toInstance.status).toBe(204);
    expect(changed.origin).toMatchObject({ name: instanceName, isPrivateAccessEnabled: false });
    expect(changed.errorResponses).toEqual([page, defaultPage]);
    expect(afterDelete.errorResponses).toEqual([defaultPage]);
  });

  it('should turn WAF rule groups on and off one by one and refuse a stale form', async () => {
    // Arrange
    const bucketName = uniqueName(NAME_PREFIX);
    const distributionName = uniqueName(NAME_PREFIX);
    const waf = `/distributions/${distributionName}/waf`;
    const loginGroup = `${waf}/rule-groups/AWSManagedRulesATPRuleSet`;
    const atpConfig = {
      loginPath: '/login',
      payloadType: 'JSON',
      usernameField: '/user',
      passwordField: '/password',
      responseInspection: { successCodes: [200], failureCodes: [401] },
    };
    await send('/buckets', 'POST', { bucketName, bundleId: 'small_1_0' });
    await send('/distributions', 'POST', {
      distributionName,
      origin: { name: bucketName },
      defaultCacheBehavior: { behavior: 'cache' },
      bundleId: 'large_1_0',
      isWafEnabled: true,
    });

    // Act
    const created = await getDistribution(distributionName);
    const statuses = [
      await send(`${waf}/rule-groups/AWSManagedRulesCommonRuleSet`, 'PUT', {}),
      await send(loginGroup, 'PUT', { atpConfig, loaded: null }),
      await send(loginGroup, 'PUT', { atpConfig, loaded: null }),
      await send(`${waf}/rule-groups/AWSManagedRulesCommonRuleSet`, 'DELETE'),
    ].map((response) => response.status);
    const changed = await getDistribution(distributionName);
    await send(waf, 'PUT', { isEnabled: false });
    const disabled = await getDistribution(distributionName);
    await send(`/distributions/${distributionName}`, 'DELETE');
    await send(`/buckets/${bucketName}?force=true`, 'DELETE');

    // Assert
    expect(created.waf).toEqual({ isEnabled: true, ruleGroups: [] });
    expect(statuses).toEqual([204, 204, 409, 204]);
    expect(changed.waf.ruleGroups).toEqual([
      {
        name: 'AWSManagedRulesATPRuleSet',
        atpConfig,
        acfpConfig: null,
        botControlConfig: null,
      },
    ]);
    expect(disabled.waf).toEqual({ isEnabled: false, ruleGroups: [] });
  });

  it('should turn off with a smaller plan what it does not include, so later saves work', async () => {
    // Arrange
    const bucketName = uniqueName(NAME_PREFIX);
    const [mediumName, smallName] = [uniqueName(NAME_PREFIX), uniqueName(NAME_PREFIX)];
    const [common, linux, php] = ['Common', 'Linux', 'PHP'].map(
      (name) => `AWSManagedRules${name}RuleSet`,
    ) as [string, string, string];
    const loaded = { isWafEnabled: true, ruleGroups: [common, linux, php] };
    await send('/buckets', 'POST', { bucketName, bundleId: 'small_1_0' });
    for (const distributionName of [mediumName, smallName]) {
      await send('/distributions', 'POST', {
        distributionName,
        origin: { name: bucketName },
        defaultCacheBehavior: { behavior: 'cache' },
        bundleId: 'large_1_0',
        isWafEnabled: true,
      });
      created.distributions.push(distributionName);
      for (const name of [common, linux, php]) {
        await send(`/distributions/${distributionName}/waf/rule-groups/${name}`, 'PUT', {});
      }
    }
    const changePlan = (name: string, body: object) =>
      send(`/distributions/${name}/bundle`, 'PUT', body);

    // Act
    const statuses = [
      await changePlan(mediumName, {
        bundleId: 'medium_1_0',
        wafToTurnOff: [linux],
        loaded: { ...loaded, ruleGroups: [common, linux] },
      }),
      await changePlan(mediumName, { bundleId: 'medium_1_0' }),
      await changePlan(mediumName, { bundleId: 'medium_1_0', wafToTurnOff: [linux, php], loaded }),
      await changePlan(smallName, { bundleId: 'small_1_0', wafToTurnOff: 'all', loaded }),
      await send(`/distributions/${mediumName}`, 'PATCH', { isEnabled: false }),
      await send(`/distributions/${smallName}`, 'PATCH', { isEnabled: false }),
    ].map((response) => response.status);
    const medium = await getDistribution(mediumName);
    const small = await getDistribution(smallName);
    for (const name of [mediumName, smallName]) await send(`/distributions/${name}`, 'DELETE');
    await send(`/buckets/${bucketName}?force=true`, 'DELETE');

    // Assert
    expect(statuses).toEqual([409, 409, 204, 204, 204, 204]);
    expect([medium.bundleId, small.bundleId]).toEqual(['medium_1_0', 'small_1_0']);
    expect(medium.waf.ruleGroups.map(({ name }) => name)).toEqual([common]);
    expect(small.waf).toEqual({ isEnabled: false, ruleGroups: [] });
  });

  it('should use a container service as an origin, and keep the service until then', async () => {
    // Arrange
    const serviceName = uniqueName(NAME_PREFIX);
    const distributionName = uniqueName(NAME_PREFIX);
    await send('/container-services', 'POST', { serviceName, power: 'nano', scale: 1 });

    // Act
    const created = await send('/distributions', 'POST', {
      distributionName,
      origin: { name: serviceName },
      defaultCacheBehavior: { behavior: 'cache' },
      bundleId: 'small_1_0',
    });
    const distribution = await getDistribution(distributionName);
    const deleteWhileUsed = await send(`/container-services/${serviceName}`, 'DELETE');
    const deletedDistribution = await send(`/distributions/${distributionName}`, 'DELETE');
    const deletedService = await send(`/container-services/${serviceName}`, 'DELETE');

    // Assert
    expect(created.status).toBe(201);
    expect(distribution.origin).toMatchObject({
      name: serviceName,
      resourceType: 'ContainerService',
      protocolPolicy: null,
    });
    expect(deleteWhileUsed.status).toBe(409);
    expect([deletedDistribution.status, deletedService.status]).toEqual([204, 204]);
  });

  it('should answer 404 when the origin does not exist', async () => {
    // Act
    const response = await send('/distributions', 'POST', {
      distributionName: uniqueName(NAME_PREFIX),
      origin: { name: uniqueName(NAME_PREFIX) },
      defaultCacheBehavior: { behavior: 'cache' },
      bundleId: 'small_1_0',
    });

    // Assert
    expect(response.status).toBe(404);
  });
});
