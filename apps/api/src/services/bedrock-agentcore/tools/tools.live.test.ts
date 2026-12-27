import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type {
  BrowserDto,
  BrowserProfileDto,
  BrowserSummaryDto,
  CodeInterpreterDto,
} from './browsers-service.js';
import type {
  ConfigurationBundleDto,
  ConfigurationBundleSummaryDto,
  ConfigurationBundleVersionDto,
} from './configuration-bundles-service.js';
import type { GatewayDto, TargetDto, TargetSummaryDto } from './gateways-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const POLL_INTERVAL_MS = 500;
const WAIT_TIMEOUT_MS = 20_000;
const SETTLING_STATUSES = new Set(['CREATING', 'UPDATING', 'SYNCHRONIZING']);
const DISCOVERY_URL = 'https://issuer.example.com/.well-known/openid-configuration';
const LAMBDA_TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' },
  ],
});
const TOOL_SCHEMA = [
  {
    name: 'get_weather',
    description: 'Weather for a city',
    inputSchema: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] },
  },
];
const OPENAPI_SCHEMA = JSON.stringify({
  openapi: '3.0.0',
  info: { title: 'Weather', version: '1' },
  servers: [{ url: 'https://weather.example.com' }],
  paths: {
    '/weather': { get: { operationId: 'getWeather', responses: { 200: { description: 'OK' } } } },
  },
});

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Browser, profile and bundle names allow letters, digits and underscores only. */
function underscoreName(prefix: string): string {
  return uniqueName(prefix).replace(/-/g, '_');
}

describeLive('AgentCore tools (live)', () => {
  const app = liveApp();
  const gatewayRoleName = uniqueName('lc-agentcore-tools-gw-role');
  const lambdaRoleName = uniqueName('lc-agentcore-tools-fn-role');
  const functionName = uniqueName('lc-agentcore-tools-fn');
  const recordingBucket = uniqueName('lc-agentcore-tools-rec');
  const recordingRoleName = uniqueName('lc-agentcore-tools-rec-role');
  const recordingS3Uri = `s3://${recordingBucket}/sessions/`;
  const browserIds: string[] = [];
  const profileIds: string[] = [];
  const gatewayIds: string[] = [];
  const bundleIds: string[] = [];
  let gatewayRoleArn = '';
  let functionArn = '';

  async function send(path: string, method = 'GET', body?: unknown) {
    const response = await app.request(`/api${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
  }

  async function readTags(arn: string): Promise<unknown> {
    const response = await send(`/bedrock-agentcore/tags?arn=${encodeURIComponent(arn)}`);
    return (response.body as { tags: unknown }).tags;
  }

  async function waitForGateway(id: string): Promise<GatewayDto> {
    const deadline = Date.now() + WAIT_TIMEOUT_MS;
    for (;;) {
      const response = await send(`/bedrock-agentcore/gateways/${id}`);
      const { gateway } = response.body as { gateway: GatewayDto };
      if (!SETTLING_STATUSES.has(gateway.status ?? '') || Date.now() > deadline) return gateway;
      await sleep(POLL_INTERVAL_MS);
    }
  }

  async function waitForTargets(gatewayId: string): Promise<TargetSummaryDto[]> {
    const deadline = Date.now() + WAIT_TIMEOUT_MS;
    for (;;) {
      const response = await send(`/bedrock-agentcore/gateways/${gatewayId}/targets`);
      const { targets } = response.body as { targets: TargetSummaryDto[] };
      const settling = targets.some((target) => SETTLING_STATUSES.has(target.status ?? ''));
      if (!settling || Date.now() > deadline) return targets;
      await sleep(POLL_INTERVAL_MS);
    }
  }

  async function deleteTargets(gatewayId: string): Promise<void> {
    const response = await send(`/bedrock-agentcore/gateways/${gatewayId}/targets`);
    if (response.status !== 200) return;
    for (const target of (response.body as { targets: TargetSummaryDto[] }).targets) {
      await send(`/bedrock-agentcore/gateways/${gatewayId}/targets/${target.id}`, 'DELETE');
    }
    const deadline = Date.now() + WAIT_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const left = await send(`/bedrock-agentcore/gateways/${gatewayId}/targets`);
      if ((left.body as { targets: TargetSummaryDto[] }).targets.length === 0) return;
      await sleep(POLL_INTERVAL_MS);
    }
  }

  beforeAll(async () => {
    const role = await send('/bedrock-agentcore/service-roles', 'POST', {
      roleName: gatewayRoleName,
    });
    expect(role.status, JSON.stringify(role.body)).toBe(HTTP_CREATED);
    gatewayRoleArn = (role.body as { role: { arn: string } }).role.arn;
    const lambdaRole = await send('/iam/roles', 'POST', {
      roleName: lambdaRoleName,
      trustPolicy: LAMBDA_TRUST_POLICY,
    });
    expect(lambdaRole.status, JSON.stringify(lambdaRole.body)).toBe(HTTP_CREATED);
    const lambda = await send('/lambda/functions', 'POST', {
      functionName,
      runtime: 'nodejs22.x',
      architecture: 'x86_64',
      executionRole: {
        type: 'existing',
        roleArn: (lambdaRole.body as { role: { arn: string } }).role.arn,
      },
    });
    expect(lambda.status, JSON.stringify(lambda.body)).toBe(HTTP_CREATED);
    functionArn = (lambda.body as { function: { functionArn: string } }).function.functionArn;
  });

  afterAll(async () => {
    for (const id of gatewayIds) {
      await deleteTargets(id);
      await send(`/bedrock-agentcore/gateways/${id}`, 'DELETE');
    }
    for (const id of browserIds) await send(`/bedrock-agentcore/browsers/${id}`, 'DELETE');
    for (const id of profileIds) await send(`/bedrock-agentcore/browser-profiles/${id}`, 'DELETE');
    for (const id of bundleIds) {
      await send(`/bedrock-agentcore/configuration-bundles/${id}`, 'DELETE');
    }
    await send(`/lambda/functions/${functionName}`, 'DELETE');
    await send(`/iam/roles/${lambdaRoleName}`, 'DELETE');
    await send(`/iam/roles/${gatewayRoleName}`, 'DELETE');
    await send(`/iam/roles/${recordingRoleName}`, 'DELETE');
    // The emulator writes a check object under the prefix when a recording browser is created
    await send(`/s3/buckets/${recordingBucket}/empty`, 'POST');
    await send(`/s3/buckets/${recordingBucket}`, 'DELETE');
  });

  it('should list the built-in browser and read the built-in code interpreter', async () => {
    // Act
    const browsers = await send('/bedrock-agentcore/browsers');
    const codeInterpreter = await send(
      '/bedrock-agentcore/code-interpreters/aws.codeinterpreter.v1',
    );

    // Assert
    expect(browsers.status).toBe(200);
    const builtIn = (browsers.body as { browsers: BrowserSummaryDto[] }).browsers.find(
      (browser) => browser.id === 'aws.browser.v1',
    );
    expect(builtIn).toMatchObject({ builtIn: true, status: 'READY' });
    expect(codeInterpreter.status).toBe(200);
    expect(
      (codeInterpreter.body as { codeInterpreter: CodeInterpreterDto }).codeInterpreter,
    ).toMatchObject({ builtIn: true, networkMode: 'SANDBOX', status: 'READY' });
  });

  it('should create a recording browser, list it and delete it', async () => {
    // Arrange
    const name = underscoreName('lc_agentcore_tools_browser');
    const bucket = await send('/s3/buckets', 'POST', { name: recordingBucket });
    expect(bucket.status, JSON.stringify(bucket.body)).toBe(HTTP_CREATED);
    const role = await send('/bedrock-agentcore/service-roles', 'POST', {
      roleName: recordingRoleName,
      recordingS3Uri,
    });
    expect(role.status, JSON.stringify(role.body)).toBe(HTTP_CREATED);
    const roleArn = (role.body as { role: { arn: string } }).role.arn;

    // Act
    const refused = await send('/bedrock-agentcore/browsers', 'POST', {
      name,
      executionRoleArn: gatewayRoleArn,
      recordingS3Uri,
    });
    const created = await send('/bedrock-agentcore/browsers', 'POST', {
      name,
      description: 'Playground live test',
      executionRoleArn: roleArn,
      recordingS3Uri,
      tags: { team: 'support' },
    });

    // Assert
    // A role that may not write there is refused, so the new role's policy is what lets it through
    expect(refused.status, JSON.stringify(refused.body)).toBe(HTTP_BAD_REQUEST);
    expect(JSON.stringify(refused.body)).toContain('does not have permission to write');
    expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
    const { browser } = created.body as { browser: BrowserDto };
    browserIds.push(browser.id);
    expect(browser).toMatchObject({
      name,
      builtIn: false,
      networkMode: 'PUBLIC',
      executionRoleArn: roleArn,
      recording: { enabled: true, bucket: recordingBucket, prefix: 'sessions/' },
    });
    expect(await readTags(browser.arn)).toEqual({ team: 'support' });
    const list = await send('/bedrock-agentcore/browsers');
    expect((list.body as { browsers: BrowserSummaryDto[] }).browsers.map(({ id }) => id)).toContain(
      browser.id,
    );
    const deleted = await send(`/bedrock-agentcore/browsers/${browser.id}`, 'DELETE');
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect((await send(`/bedrock-agentcore/browsers/${browser.id}`)).status).toBe(HTTP_NOT_FOUND);
  });

  it('should create, list and delete a browser profile', async () => {
    // Arrange
    const name = underscoreName('lc_agentcore_tools_profile');

    // Act
    const created = await send('/bedrock-agentcore/browser-profiles', 'POST', {
      name,
      description: 'Playground live test',
      tags: { team: 'support', stage: 'test' },
    });

    // Assert
    expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
    const { browserProfile } = created.body as { browserProfile: BrowserProfileDto };
    profileIds.push(browserProfile.id);
    expect(browserProfile).toMatchObject({ name, status: 'READY' });
    const list = await send('/bedrock-agentcore/browser-profiles');
    expect(
      (list.body as { browserProfiles: BrowserProfileDto[] }).browserProfiles.map(({ id }) => id),
    ).toContain(browserProfile.id);
    const changedTags = await send('/bedrock-agentcore/tags', 'PUT', {
      arn: browserProfile.arn,
      tags: { team: 'sales' },
      loaded: { team: 'support', stage: 'test' },
    });
    expect(changedTags.status, JSON.stringify(changedTags.body)).toBe(HTTP_NO_CONTENT);
    expect(await readTags(browserProfile.arn)).toEqual({ team: 'sales' });
    const deleted = await send(
      `/bedrock-agentcore/browser-profiles/${browserProfile.id}`,
      'DELETE',
    );
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
  });

  it('should run a gateway with three kinds of targets from create to delete', async () => {
    // Arrange
    const name = uniqueName('lc-agentcore-tools-gw');

    // Act: create with JWT, then switch to IAM
    const created = await send('/bedrock-agentcore/gateways', 'POST', {
      name,
      roleArn: gatewayRoleArn,
      authorizer: {
        type: 'CUSTOM_JWT',
        discoveryUrl: DISCOVERY_URL,
        allowedClients: ['lc-client'],
      },
    });
    expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
    const gatewayId = (created.body as { gateway: GatewayDto }).gateway.id;
    gatewayIds.push(gatewayId);
    const ready = await waitForGateway(gatewayId);
    const updated = await send(`/bedrock-agentcore/gateways/${gatewayId}`, 'PATCH', {
      description: 'Playground live test',
      authorizer: { type: 'AWS_IAM' },
    });
    const afterUpdate = await waitForGateway(gatewayId);

    // Assert
    expect(ready).toMatchObject({
      status: 'READY',
      authorizerType: 'CUSTOM_JWT',
      protocolType: 'MCP',
      jwt: { discoveryUrl: DISCOVERY_URL, allowedClients: ['lc-client'] },
    });
    expect(ready.url).toContain(gatewayId);
    expect(updated.status, JSON.stringify(updated.body)).toBe(200);
    expect(afterUpdate).toMatchObject({
      name,
      status: 'READY',
      authorizerType: 'AWS_IAM',
      description: 'Playground live test',
      jwt: null,
    });

    // Act: add a Lambda, an OpenAPI and an MCP server target
    const targetsPath = `/bedrock-agentcore/gateways/${gatewayId}/targets`;
    const lambda = await send(targetsPath, 'POST', {
      name: 'lc-agentcore-tools-lambda',
      configuration: { type: 'LAMBDA', lambdaArn: functionArn, toolSchema: TOOL_SCHEMA },
      outboundAuth: { type: 'GATEWAY_IAM_ROLE' },
    });
    const openApi = await send(targetsPath, 'POST', {
      name: 'lc-agentcore-tools-openapi',
      configuration: { type: 'OPEN_API_SCHEMA', schema: OPENAPI_SCHEMA },
      outboundAuth: {
        type: 'API_KEY',
        providerArn:
          'arn:aws:bedrock-agentcore:us-east-1:000000000000:token-vault/default/apikeycredentialprovider/lc-none',
        parameterName: 'x-api-key',
      },
    });
    const mcp = await send(targetsPath, 'POST', {
      name: 'lc-agentcore-tools-mcp',
      configuration: { type: 'MCP_SERVER', endpoint: 'https://mcp.example.com/mcp' },
      outboundAuth: { type: 'NONE' },
    });
    const targets = await waitForTargets(gatewayId);

    // Assert
    for (const response of [lambda, openApi, mcp]) {
      expect(response.status, JSON.stringify(response.body)).toBe(HTTP_CREATED);
    }
    const byName = new Map(targets.map((target) => [target.name, target]));
    expect(byName.get('lc-agentcore-tools-lambda')).toMatchObject({
      status: 'READY',
      targetType: 'LAMBDA',
    });
    expect(byName.get('lc-agentcore-tools-openapi')).toMatchObject({
      status: 'READY',
      targetType: 'OPEN_API_SCHEMA',
    });
    // The emulator calls the endpoint, which does not serve MCP
    expect(byName.get('lc-agentcore-tools-mcp')).toMatchObject({
      status: 'FAILED',
      targetType: 'MCP_SERVER',
    });
    const lambdaId = (lambda.body as { target: TargetDto }).target.id;
    const lambdaTarget = await send(`${targetsPath}/${lambdaId}`);
    expect((lambdaTarget.body as { target: TargetDto }).target).toMatchObject({
      configuration: { type: 'LAMBDA', lambdaArn: functionArn, toolSchema: TOOL_SCHEMA },
      outboundAuth: [{ type: 'GATEWAY_IAM_ROLE' }],
    });

    // Act: synchronize, then delete
    const mcpId = (mcp.body as { target: TargetDto }).target.id;
    const synchronized = await send(
      `/bedrock-agentcore/gateways/${gatewayId}/synchronize`,
      'POST',
      {
        targetId: mcpId,
      },
    );
    const refusedSync = await send(`/bedrock-agentcore/gateways/${gatewayId}/synchronize`, 'POST', {
      targetId: lambdaId,
    });
    const refusedDelete = await send(`/bedrock-agentcore/gateways/${gatewayId}`, 'DELETE');
    await waitForTargets(gatewayId);
    await deleteTargets(gatewayId);
    const deleted = await send(`/bedrock-agentcore/gateways/${gatewayId}`, 'DELETE');

    // Assert
    expect(synchronized.status, JSON.stringify(synchronized.body)).toBe(200);
    expect((synchronized.body as { target: TargetDto }).target.lastSynchronizedAt).not.toBeNull();
    expect(refusedSync.status).toBe(HTTP_BAD_REQUEST);
    expect(refusedDelete.status).toBe(HTTP_BAD_REQUEST);
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
  });

  it('should create a configuration bundle, read its version and delete it', async () => {
    // Arrange
    const name = underscoreName('lc_agentcore_tools_bundle');
    const componentId = 'arn:aws:bedrock-agentcore:us-east-1:000000000000:gateway/lc-component';

    // Act
    const created = await send('/bedrock-agentcore/configuration-bundles', 'POST', {
      name,
      description: 'Playground live test',
      commitMessage: 'First version',
      components: [{ id: componentId, configuration: '{"model":"fast"}' }],
      tags: { team: 'support' },
    });

    // Assert
    expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
    const { configurationBundle } = created.body as { configurationBundle: ConfigurationBundleDto };
    bundleIds.push(configurationBundle.id);
    expect(configurationBundle).toMatchObject({
      name,
      description: 'Playground live test',
      components: [{ id: componentId, configuration: '{"model":"fast"}' }],
      lineage: { branchName: 'mainline', commitMessage: 'First version' },
    });
    expect(configurationBundle.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(await readTags(configurationBundle.arn)).toEqual({ team: 'support' });
    const version = await send(
      `/bedrock-agentcore/configuration-bundles/${configurationBundle.id}/versions/${configurationBundle.versionId}`,
    );
    expect(version.status, JSON.stringify(version.body)).toBe(200);
    expect((version.body as { version: ConfigurationBundleVersionDto }).version).toMatchObject({
      versionId: configurationBundle.versionId,
      lineage: { commitMessage: 'First version' },
    });

    // Act and assert: a change makes a version, and the page with the old one cannot save
    const bundlePath = `/bedrock-agentcore/configuration-bundles/${configurationBundle.id}`;
    const addedId = 'arn:aws:bedrock-agentcore:us-east-1:000000000000:gateway/lc-added';
    // Whole numbers that a double cannot hold: the service stores them as they are
    const largeNumbers = '{"ids":[12345678901234567890,-9007199254740993]}';
    const change = {
      commitMessage: 'Second version',
      components: { set: [{ id: addedId, configuration: largeNumbers }], remove: [] },
      loaded: { versionId: configurationBundle.versionId },
    };
    const updated = await send(bundlePath, 'PATCH', change);
    expect(updated.status, JSON.stringify(updated.body)).toBe(200);
    expect(updated.body).toMatchObject({
      configurationBundle: {
        description: 'Playground live test',
        components: expect.arrayContaining([
          { id: componentId, configuration: '{"model":"fast"}' },
          { id: addedId, configuration: largeNumbers },
        ]),
        lineage: { parentVersionIds: [configurationBundle.versionId] },
      },
    });
    expect((await send(bundlePath, 'PATCH', change)).status).toBe(409);
    expect((await send(`${bundlePath}/versions`)).body).toMatchObject({
      versions: [
        { versionId: configurationBundle.versionId, lineage: { commitMessage: 'First version' } },
        { lineage: { branchName: 'mainline', commitMessage: 'Second version' } },
      ],
    });

    const list = await send('/bedrock-agentcore/configuration-bundles');
    expect(
      (
        list.body as { configurationBundles: ConfigurationBundleSummaryDto[] }
      ).configurationBundles.map(({ id }) => id),
    ).toContain(configurationBundle.id);
    const deleted = await send(
      `/bedrock-agentcore/configuration-bundles/${configurationBundle.id}`,
      'DELETE',
    );
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    const missing = await send(
      `/bedrock-agentcore/configuration-bundles/${configurationBundle.id}`,
    );
    expect(missing.status).toBe(HTTP_NOT_FOUND);
  });
});
