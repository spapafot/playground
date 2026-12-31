import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  app,
  createApigatewayRole,
  createBlockingWebAcl,
  expectStatus,
  invokeDeployedApi,
  LIVE_NAME_PREFIX,
  readJson,
  readLogMessages,
  removeLogGroup,
  removeRole,
  sendJson,
} from '../apigateway-live-helpers.js';
import type { AccountSettings } from '../rest-apis/rest-api-mappers.js';
import type { RestDeployment, RestStageDetail } from './rest-stage-mappers.js';

const STAGE_NAME = 'live';
const WAIT_OPTIONS = { timeout: 15_000, interval: 250 };
const LOG_GROUP_ARN = 'arn:aws:logs:us-east-1:000000000000:log-group:lc-apigw-access';

function versionTemplate(version: string) {
  return `{"version": "${version}", "color": "$stageVariables.color"}`;
}

describeLive('REST API stages and deployments against the emulator', () => {
  let apiId = '';
  let rootId = '';
  let invokeUrl = '';
  const apiPath = () => `/api/apigateway/rest-apis/${apiId}`;
  const stagePath = () => `${apiPath()}/stages/${STAGE_NAME}`;

  async function setVersion(version: string): Promise<void> {
    await expectStatus(
      await sendJson(
        `${apiPath()}/resources/${rootId}/methods/GET/integration-responses/200`,
        'PUT',
        {
          selectionPattern: '',
          contentHandling: null,
          headerMappings: {},
          templates: { 'application/json': versionTemplate(version) },
        },
      ),
      200,
    );
  }

  async function deploy(description: string): Promise<void> {
    await expectStatus(
      await sendJson(`${apiPath()}/deployments`, 'POST', { stageName: STAGE_NAME, description }),
      201,
    );
  }

  async function invoke(): Promise<{ version: string; color: string }> {
    const response = await invokeDeployedApi(invokeUrl);
    expect(response.status, response.body).toBe(200);
    return JSON.parse(response.body) as { version: string; color: string };
  }

  async function readStage(): Promise<RestStageDetail> {
    return (await readJson<{ stage: RestStageDetail }>(await app.request(stagePath()), 200)).stage;
  }

  beforeAll(async () => {
    const { restApi } = await readJson<{ restApi: { id: string; rootResourceId: string } }>(
      await sendJson('/api/apigateway/rest-apis', 'POST', {
        name: uniqueName(LIVE_NAME_PREFIX),
        endpointType: 'REGIONAL',
        ipAddressType: 'ipv4',
      }),
      201,
    );
    apiId = restApi.id;
    rootId = restApi.rootResourceId;
    await expectStatus(
      await sendJson(`${apiPath()}/resources/${rootId}/methods`, 'POST', {
        httpMethod: 'GET',
        integration: { type: 'mock' },
      }),
      201,
    );
    await setVersion('one');
    await deploy('First version');
    invokeUrl = (await readStage()).invokeUrl;
  });

  afterAll(async () => {
    if (apiId) await app.request(apiPath(), { method: 'DELETE' });
  });

  it('should map stage variables and roll the stage back to an earlier deployment', async () => {
    // Arrange
    await expectStatus(
      await sendJson(`${stagePath()}/variables`, 'PUT', { variables: { color: 'blue' } }),
      200,
    );
    const first = await invoke();
    await setVersion('two');
    await deploy('Second version');
    const second = await invoke();
    const { deployments } = await readJson<{ deployments: RestDeployment[] }>(
      await app.request(`${apiPath()}/deployments`),
      200,
    );
    const older = deployments.find((deployment) => deployment.description === 'First version');
    const newer = deployments.find((deployment) => deployment.description === 'Second version');

    // Act
    await expectStatus(
      await sendJson(`${stagePath()}/deployment`, 'PUT', { deploymentId: older?.id }),
      200,
    );
    const rolledBack = await invoke();

    // Assert
    expect(first).toEqual({ version: 'one', color: 'blue' });
    expect(second).toEqual({ version: 'two', color: 'blue' });
    expect(newer?.stages).toEqual([STAGE_NAME]);
    expect(older?.stages).toEqual([]);
    expect(rolledBack).toEqual({ version: 'one', color: 'blue' });
  });

  it('should refuse to delete the deployment a stage serves and delete an unused one', async () => {
    // Arrange
    const { deploymentId } = await readStage();
    await deploy('Spare version');
    const { deployments } = await readJson<{ deployments: RestDeployment[] }>(
      await app.request(`${apiPath()}/deployments`),
      200,
    );
    await expectStatus(await sendJson(`${stagePath()}/deployment`, 'PUT', { deploymentId }), 200);
    const spare = deployments.find((deployment) => deployment.description === 'Spare version');

    // Act
    const refused = await app.request(`${apiPath()}/deployments/${deploymentId}`, {
      method: 'DELETE',
    });
    const deleted = await app.request(`${apiPath()}/deployments/${spare?.id}`, {
      method: 'DELETE',
    });

    // Assert
    expect(refused.status, await refused.text()).toBe(400);
    expect(deleted.status, await deleted.text()).toBe(204);
  });

  it('should send canary traffic to the canary deployment and promote it', async () => {
    // Arrange
    await expectStatus(
      await sendJson(`${stagePath()}/canary`, 'POST', {
        percentTraffic: 100,
        stageVariableOverrides: { color: 'red' },
        useStageCache: false,
      }),
      201,
    );
    await setVersion('canary');
    await expectStatus(
      await sendJson(`${stagePath()}/canary/deployments`, 'POST', { description: 'Canary' }),
      201,
    );
    const throughCanary = await invoke();

    // Act
    const { stage } = await readJson<{ stage: RestStageDetail }>(
      await sendJson(`${stagePath()}/canary/promote`, 'POST', {}),
      200,
    );
    const afterPromotion = await invoke();

    // Assert
    expect(throughCanary).toEqual({ version: 'canary', color: 'red' });
    expect(stage.canary).toBeNull();
    expect(stage.variables).toEqual({ color: 'red' });
    expect(afterPromotion).toEqual({ version: 'canary', color: 'red' });
  });

  it('should save tracing, throttling and access logging', async () => {
    // Act
    const { stage } = await readJson<{ stage: RestStageDetail }>(
      await sendJson(`${stagePath()}/settings`, 'PUT', {
        description: 'Served to testers',
        tracingEnabled: true,
        throttling: { rateLimit: 20, burstLimit: 10 },
        accessLog: { destinationArn: LOG_GROUP_ARN, format: '{"id":"$context.requestId"}' },
      }),
      200,
    );
    const { stage: cleared } = await readJson<{ stage: RestStageDetail }>(
      await sendJson(`${stagePath()}/settings`, 'PUT', {
        description: '',
        tracingEnabled: false,
        throttling: null,
        accessLog: null,
      }),
      200,
    );

    // Assert
    expect(stage).toMatchObject({
      description: 'Served to testers',
      tracingEnabled: true,
      throttling: { enabled: true, rateLimit: 20, burstLimit: 10 },
      accessLog: { destinationArn: LOG_GROUP_ARN, format: '{"id":"$context.requestId"}' },
    });
    expect(cleared).toMatchObject({
      description: null,
      tracingEnabled: false,
      throttling: { enabled: false },
      accessLog: null,
    });
  });

  it('should answer 403 once a web ACL blocks the requests, and work again without it', async () => {
    // Arrange
    const { webAclArn, deleteWebAcl } = await createBlockingWebAcl(uniqueName(LIVE_NAME_PREFIX));
    const callUntil = (status: number) =>
      vi.waitFor(
        async () => expect((await invokeDeployedApi(invokeUrl)).status).toBe(status),
        WAIT_OPTIONS,
      );

    try {
      // Act
      await expectStatus(await sendJson(`${stagePath()}/settings`, 'PUT', { webAclArn }), 200);
      const guarded = await readStage();
      await callUntil(403);
      await expectStatus(
        await sendJson(`${stagePath()}/settings`, 'PUT', { webAclArn: null }),
        200,
      );

      // Assert
      expect(guarded.webAclArn).toBe(webAclArn);
      expect((await readStage()).webAclArn).toBeNull();
      await callUntil(200);
    } finally {
      await deleteWebAcl();
    }
  });

  it('should name the web ACL when it was deleted before the save', async () => {
    // Arrange
    const name = uniqueName(LIVE_NAME_PREFIX);
    const { webAclArn, deleteWebAcl } = await createBlockingWebAcl(name);
    await deleteWebAcl();

    // Act
    const response = await sendJson(`${stagePath()}/settings`, 'PUT', { webAclArn });

    // Assert
    expect(response.status).toBe(404);
    expect(await response.text()).toContain(`The web ACL ${name} doesn't exist any more.`);
    expect((await readStage()).webAclArn).toBeNull();
  });
});

describeLive('API Gateway account settings against the emulator', () => {
  let previousRoleArn: string | null = null;
  let removeLogsRole = async () => undefined as void;
  let apiId = '';

  beforeAll(async () => {
    const { account } = await readJson<{ account: AccountSettings }>(
      await app.request('/api/apigateway/account'),
      200,
    );
    previousRoleArn = account.cloudwatchRoleArn;
  });

  afterAll(async () => {
    await sendJson(
      '/api/apigateway/account/cloudwatch-role',
      'PUT',
      previousRoleArn ? { mode: 'existing', roleArn: previousRoleArn } : { mode: 'none' },
    );
    if (apiId) {
      await app.request(`/api/apigateway/rest-apis/${apiId}`, { method: 'DELETE' });
      // Turning on execution logging makes API Gateway create the stage's log group
      await removeLogGroup(`API-Gateway-Execution-Logs_${apiId}/${STAGE_NAME}`);
    }
    await removeLogsRole();
  });

  it('should turn on execution logging only once the account has a CloudWatch Logs role', async () => {
    // Arrange
    const role = await createApigatewayRole(uniqueName(LIVE_NAME_PREFIX));
    removeLogsRole = role.remove;
    const { restApi } = await readJson<{ restApi: { id: string; rootResourceId: string } }>(
      await sendJson('/api/apigateway/rest-apis', 'POST', {
        name: uniqueName(LIVE_NAME_PREFIX),
        endpointType: 'REGIONAL',
        ipAddressType: 'ipv4',
      }),
      201,
    );
    apiId = restApi.id;
    const apiPath = `/api/apigateway/rest-apis/${apiId}`;
    await expectStatus(
      await sendJson(`${apiPath}/resources/${restApi.rootResourceId}/methods`, 'POST', {
        httpMethod: 'GET',
        integration: { type: 'mock' },
      }),
      201,
    );
    await expectStatus(
      await sendJson(`${apiPath}/deployments`, 'POST', { stageName: STAGE_NAME }),
      201,
    );
    const logging = { logging: { level: 'INFO', dataTrace: true, detailedMetrics: true } };
    await expectStatus(
      await sendJson('/api/apigateway/account/cloudwatch-role', 'PUT', { mode: 'none' }),
      200,
    );

    // Act
    const withoutRole = await sendJson(`${apiPath}/stages/${STAGE_NAME}/settings`, 'PUT', logging);
    const { account } = await readJson<{ account: AccountSettings }>(
      await sendJson('/api/apigateway/account/cloudwatch-role', 'PUT', {
        mode: 'existing',
        roleArn: role.roleArn,
      }),
      200,
    );
    const { stage } = await readJson<{ stage: RestStageDetail }>(
      await sendJson(`${apiPath}/stages/${STAGE_NAME}/settings`, 'PUT', logging),
      200,
    );

    await invokeDeployedApi(stage.invokeUrl);
    const messages = await readLogMessages(`API-Gateway-Execution-Logs_${apiId}/${STAGE_NAME}`);

    // Assert
    expect(withoutRole.status, await withoutRole.text()).toBe(400);
    expect(account.cloudwatchRoleArn).toBe(role.roleArn);
    expect(stage.logging).toEqual({ level: 'INFO', dataTrace: true, detailedMetrics: true });
    expect(messages.some((message) => message.includes('Starting execution for request'))).toBe(
      true,
    );
  });

  it('should make a new role that API Gateway can assume and set it', async () => {
    // Arrange
    const roleName = uniqueName(LIVE_NAME_PREFIX);

    try {
      // Act
      const { account } = await readJson<{ account: AccountSettings }>(
        await sendJson('/api/apigateway/account/cloudwatch-role', 'PUT', { mode: 'new', roleName }),
        200,
      );
      const { roles } = await readJson<{ roles: { name: string; servicePrincipals: string[] }[] }>(
        await app.request('/api/apigateway/service-roles'),
        200,
      );

      // Assert
      expect(account.cloudwatchRoleArn).toMatch(new RegExp(`:role/${roleName}$`));
      expect(roles.find((role) => role.name === roleName)?.servicePrincipals).toEqual([
        'apigateway.amazonaws.com',
      ]);
    } finally {
      await sendJson('/api/apigateway/account/cloudwatch-role', 'PUT', { mode: 'none' });
      await removeRole(roleName);
    }
  });

  it('should refuse a role that API Gateway cannot assume', async () => {
    // Act
    const response = await sendJson('/api/apigateway/account/cloudwatch-role', 'PUT', {
      mode: 'existing',
      roleArn: `arn:aws:iam::000000000000:role/${uniqueName(LIVE_NAME_PREFIX)}`,
    });

    // Assert
    expect(response.status, await response.text()).toBe(400);
  });
});
