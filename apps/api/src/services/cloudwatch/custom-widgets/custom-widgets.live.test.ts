import { CreateRoleCommand, DeleteRoleCommand, IAMClient } from '@aws-sdk/client-iam';
import {
  CreateFunctionCommand,
  DeleteFunctionCommand,
  GetFunctionConfigurationCommand,
  LambdaClient,
} from '@aws-sdk/client-lambda';
import { strToU8, zipSync } from 'fflate';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { LAMBDA_LIVE_TEST_TIMEOUT_MS } from '../../../test/live-lambda.js';

const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const ACTIVE_POLL_ATTEMPTS = 40;
const POLL_INTERVAL_MS = 250;
const TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' },
  ],
});
// Answers as the console's samples do: HTML, Markdown in JSON, or an error
const HANDLER_SOURCE = `export const handler = async (event) => {
  if (event.describe) return '## Hello from ' + event.widgetContext.widgetId;
  if (event.mode === 'echo') return { form: event.widgetContext.forms.all, page: event.page };
  if (event.mode === 'markdown') return { markdown: '# Hello ' + event.name };
  if (event.mode === 'fail') throw new Error('No data for ' + event.name);
  return '<p>' + event.widgetContext.dashboardName + ' ' + event.name + ' ' + event.widgetContext.width + '</p>';
};
`;

const widgetContext = {
  dashboardName: 'lc-cw-dv-dashboard',
  widgetId: 'widget-1',
  title: 'Hello',
  timeRange: { mode: 'relative', start: 1_000, end: 4_000, relativeStart: 3_000 },
  period: 300,
  isAutoPeriod: true,
  width: 480,
  height: 240,
};

describeLive('custom widgets (live)', () => {
  const app = liveApp();
  const config = loadConfig();
  const clients = new ClientFactory(config, new EmulatorConnection(config));
  const lambda = clients.provider('live-custom-widget-lambda', (base) => new LambdaClient(base));
  const iam = clients.provider('live-custom-widget-iam', (base) => new IAMClient(base));
  const functionName = uniqueName('lc-cw-dv-fn');
  let functionArn = '';

  beforeAll(async () => {
    const { Role: role } = await iam().send(
      new CreateRoleCommand({ RoleName: functionName, AssumeRolePolicyDocument: TRUST_POLICY }),
    );
    const created = await lambda().send(
      new CreateFunctionCommand({
        FunctionName: functionName,
        Runtime: 'nodejs22.x',
        Role: role?.Arn,
        Handler: 'index.handler',
        Code: { ZipFile: zipSync({ 'index.mjs': strToU8(HANDLER_SOURCE) }) },
      }),
    );
    functionArn = created.FunctionArn ?? '';
    for (let attempt = 0; attempt < ACTIVE_POLL_ATTEMPTS; attempt += 1) {
      const configuration = await lambda().send(
        new GetFunctionConfigurationCommand({ FunctionName: functionName }),
      );
      if (configuration.State === 'Active') break;
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
  }, LAMBDA_LIVE_TEST_TIMEOUT_MS);

  afterAll(async () => {
    await lambda()
      .send(new DeleteFunctionCommand({ FunctionName: functionName }))
      .catch(() => undefined);
    await iam()
      .send(new DeleteRoleCommand({ RoleName: functionName }))
      .catch(() => undefined);
  });

  async function callWidget(
    endpoint: string,
    params: Record<string, unknown>,
    forms?: Record<string, string>,
  ) {
    return app.request('/api/cloudwatch/custom-widgets/call', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint, params, widgetContext, forms }),
    });
  }

  it(
    'should return the HTML, Markdown or error the function answers',
    async () => {
      // Act
      const html = await callWidget(functionArn, { name: 'orders' });
      const markdown = await callWidget(functionName, { name: 'orders', mode: 'markdown' });
      const failed = await callWidget(functionArn, { name: 'orders', mode: 'fail' });

      // Assert
      expect(html.status).toBe(HTTP_OK);
      expect(await html.json()).toEqual({
        result: { kind: 'html', content: '<p>lc-cw-dv-dashboard orders 480</p>' },
      });
      expect(await markdown.json()).toEqual({
        result: { kind: 'markdown', content: '# Hello orders' },
      });
      expect(await failed.json()).toEqual({
        result: { kind: 'error', errorType: 'Error', message: 'No data for orders' },
      });
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );

  it(
    "should ask for the function's documentation and send a cwdb-action's form values",
    async () => {
      // Act
      const described = await callWidget(functionArn, { describe: true });
      const echoed = await callWidget(functionArn, { mode: 'echo', page: 2 }, { region: 'eu' });

      // Assert
      expect(await described.json()).toEqual({
        result: { kind: 'html', content: '## Hello from widget-1' },
      });
      expect(await echoed.json()).toEqual({
        result: {
          kind: 'json',
          content: '{\n  "form": {\n    "region": "eu"\n  },\n  "page": 2\n}',
        },
      });
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );

  it('should answer 404 for a function that does not exist', async () => {
    const response = await callWidget(`${functionName}-missing`, {});

    expect(response.status).toBe(HTTP_NOT_FOUND);
  });
});
