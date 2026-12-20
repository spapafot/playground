// Browser smoke test for creating API Gateway APIs: the API types, the example REST API,
// Import HTTP API and a WebSocket API with its routes, authorizers, models, stages, access logging,
// metrics, settings and a usage plan. Needs the API, the web dev server and the emulator running.
// Usage: node scripts/smoke/apigateway-create.mjs [screenshot directory]
//
// The browser cannot open a WebSocket connection to the emulator, so the WebSocket part checks
// the pages and the stage URL; the live tests connect to it. The authorizer and the Lambda route
// name a function that does not exist, without an invoke permission: API Gateway only calls it
// when a client connects or sends a message.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const webSocketName = `lc-apigw-smoke-ws-${suffix}`;
const importedName = `lc-apigw-smoke-import-${suffix}`;
const accessLogGroup = `lc-apigw-smoke-access-${suffix}`;
const usagePlanName = `lc-apigw-smoke-ws-plan-${suffix}`;
const AUTHORIZER_FUNCTION_NAME = `lc-apigw-smoke-auth-${suffix}`;
const AUTHORIZER_FUNCTION_ARN = `arn:aws:lambda:us-east-1:000000000000:function:${AUTHORIZER_FUNCTION_NAME}`;
const API_ID_IN_PATH = /\/apis\/(?:rest|http|websocket)\/([^/]+)\//;
const HTTP_DEFINITION = JSON.stringify(
  {
    openapi: '3.0.1',
    info: { title: importedName, version: '1' },
    paths: {
      '/orders': {
        get: {
          responses: { 200: { description: 'The orders' } },
          'x-amazon-apigateway-integration': {
            type: 'HTTP_PROXY',
            httpMethod: 'GET',
            uri: 'https://example.com',
            payloadFormatVersion: '1.0',
          },
        },
      },
    },
  },
  null,
  2,
);
/** What the walk created, so clean-up deletes it even when a step fails. */
// Cloudscape reports misused components as console warnings with this prefix
const CLOUDSCAPE_WARNING_PREFIX = '[AwsUi]';

/** runSmoke records console errors only, so the walk collects Cloudscape's warnings itself. */
function collectCloudscapeWarnings(page, log) {
  const warnings = [];
  page.on('console', (message) => {
    if (message.type() !== 'warning' || !message.text().includes(CLOUDSCAPE_WARNING_PREFIX)) return;
    warnings.push(message.text());
    log(`Cloudscape warning: ${message.text()}`);
  });
  return warnings;
}

function failOnCloudscapeWarnings(warnings) {
  if (warnings.length === 0) return;
  throw new Error(`${warnings.length} Cloudscape warning(s): ${warnings.join(' | ')}`);
}

const created = { webSocketApiId: null, restApiId: null, httpApiId: null, usagePlanId: null };

function apiIdOf(page) {
  return API_ID_IN_PATH.exec(new URL(page.url()).pathname)?.[1] ?? null;
}

await runSmoke({
  name: 'apigateway-create',
  warmUpPaths: [
    '/apigateway/apis/create',
    '/apigateway/apis/create/websocket',
    '/apigateway/apis/create/http/import',
    '/apigateway/apis/create/rest?type=example',
    '/apigateway/apis/websocket/lc-apigw-missing/routes',
    '/apigateway/apis/websocket/lc-apigw-missing/authorizers',
    '/apigateway/apis/websocket/lc-apigw-missing/models',
    '/apigateway/apis/websocket/lc-apigw-missing/stages',
    '/apigateway/apis/websocket/lc-apigw-missing/metrics',
    '/apigateway/apis/websocket/lc-apigw-missing/settings',
  ],
  async walk({ page, log, openPage, screenshot, expectText, chooseOption, setEditorText }) {
    const cloudscapeWarnings = collectCloudscapeWarnings(page, log);
    log('Choose an API type');
    await openPage('/apigateway/apis/create');
    for (const title of ['HTTP API', 'WebSocket API', 'REST API']) {
      await page.getByRole('heading', { name: title, exact: true }).waitFor();
    }
    await screenshot('api-types');

    log(`Create WebSocket API ${webSocketName}`);
    await page.getByRole('button', { name: 'Build WebSocket API' }).click();
    await page.getByPlaceholder('My WebSocket API').fill(webSocketName);
    await page.getByRole('button', { name: 'Add $default' }).click();
    await chooseOption(/^Integration type/, /^Mock/);
    await page.getByRole('checkbox', { name: /Send the integration's response/ }).check();
    await screenshot('create-websocket-api');
    await page.getByRole('button', { name: 'Create API' }).click();
    await page.waitForURL(/\/apigateway\/apis\/websocket\/[^/]+\/routes$/);
    created.webSocketApiId = apiIdOf(page);
    await expectText(`Successfully created API ${webSocketName}`);
    await page
      .getByRole('row', { name: /\$default/ })
      .getByText('Sent to the client')
      .waitFor();

    log('Add a custom route');
    await page.getByRole('button', { name: 'Create route' }).click();
    const routeDialog = page.getByRole('dialog');
    await routeDialog.getByPlaceholder('sendmessage').fill('ping');
    await routeDialog.getByRole('button', { name: /^Integration type/ }).click();
    await page.getByRole('option', { name: /^Mock/ }).click();
    await routeDialog.getByRole('button', { name: 'Create route' }).click();
    await expectText('Successfully created route ping.');
    await screenshot('websocket-routes');

    log('Add a Lambda route without proxy');
    await page.getByRole('button', { name: 'Create route' }).click();
    const lambdaDialog = page.getByRole('dialog');
    await lambdaDialog.getByPlaceholder('sendmessage').fill('shape');
    const routeFunctionField = lambdaDialog.getByRole('combobox', { name: /Lambda function/ });
    await routeFunctionField.fill(AUTHORIZER_FUNCTION_ARN);
    await routeFunctionField.press('Escape');
    await lambdaDialog.getByRole('checkbox', { name: /Grant API Gateway permission/ }).uncheck();
    await lambdaDialog.getByRole('checkbox', { name: /Lambda proxy integration/ }).uncheck();
    await lambdaDialog.getByRole('textbox', { name: 'Request template' }).waitFor();
    await screenshot('websocket-lambda-templates');
    await lambdaDialog.getByRole('button', { name: 'Create route' }).click();
    await expectText('Successfully created route shape.');

    log('Create an authorizer');
    await page.getByRole('link', { name: 'Authorizers', exact: true }).click();
    await page.waitForURL(/\/authorizers$/);
    await page.getByRole('button', { name: 'Create authorizer' }).click();
    const authorizerDialog = page.getByRole('dialog');
    await authorizerDialog.getByRole('textbox', { name: 'Name', exact: true }).fill('token');
    const functionField = authorizerDialog.getByRole('combobox', { name: /Lambda function/ });
    // A bare function name, which the console turns into the function ARN.
    await functionField.fill(AUTHORIZER_FUNCTION_NAME);
    await functionField.press('Escape');
    await authorizerDialog
      .getByRole('checkbox', { name: /Grant API Gateway permission/ })
      .uncheck();
    await screenshot('websocket-create-authorizer');
    await authorizerDialog.getByRole('button', { name: 'Create authorizer' }).click();
    await expectText('Successfully created authorizer token.');
    await page.getByRole('row', { name: /token/ }).getByText('Query string token').waitFor();

    log('Add $connect and attach the authorizer');
    await page.getByRole('link', { name: 'Routes', exact: true }).click();
    await page.waitForURL(/\/routes$/);
    await page.getByRole('button', { name: 'Create route' }).click();
    const connectDialog = page.getByRole('dialog');
    await connectDialog.getByPlaceholder('sendmessage').fill('$connect');
    await connectDialog.getByRole('button', { name: /^Integration type/ }).click();
    if (await page.getByRole('option', { name: /^Mock/ }).count()) {
      throw new Error('$connect offers a mock integration');
    }
    await page.getByRole('option', { name: /^HTTP/ }).click();
    await connectDialog.getByRole('textbox', { name: /URL endpoint/ }).fill('https://example.com');
    await connectDialog.getByRole('button', { name: 'Create route' }).click();
    await expectText('Successfully created route $connect.');
    await page
      .getByRole('row', { name: /\$connect/ })
      .getByRole('radio')
      .click();
    await page.getByRole('button', { name: 'Edit authorization' }).click();
    const authorizationDialog = page.getByRole('dialog');
    await authorizationDialog.getByRole('radio', { name: /Lambda authorizer/ }).check();
    await authorizationDialog.getByRole('button', { name: /^Authorizer/ }).click();
    await page.getByRole('option', { name: /token/ }).click();
    await authorizationDialog.getByRole('checkbox', { name: /API key required/ }).check();
    await authorizationDialog.getByRole('button', { name: 'Save changes' }).click();
    await expectText('Successfully updated the authorization of $connect.');
    const connectRow = page.getByRole('row', { name: /\$connect/ });
    await connectRow.getByText('token').waitFor();
    await connectRow.getByText('Required', { exact: true }).waitFor();
    await screenshot('websocket-connect-authorization');

    log('Create a model and check the ping messages against it');
    await page.getByRole('link', { name: 'Models', exact: true }).click();
    await page.waitForURL(/\/models$/);
    await page.getByRole('button', { name: 'Create model' }).click();
    const modelDialog = page.getByRole('dialog');
    await modelDialog.getByRole('textbox', { name: 'Name', exact: true }).fill('PingMessage');
    await screenshot('websocket-create-model');
    await modelDialog.getByRole('button', { name: 'Create model' }).click();
    await expectText('Successfully created model PingMessage.');
    await page.getByRole('link', { name: 'Routes', exact: true }).click();
    await page.waitForURL(/\/routes$/);
    await page.getByRole('row', { name: /ping/ }).getByRole('radio').click();
    await page.getByRole('button', { name: 'Edit request models' }).click();
    const requestModelDialog = page.getByRole('dialog');
    await requestModelDialog.getByRole('button', { name: 'Add model' }).click();
    await requestModelDialog.getByRole('button', { name: /Choose a model/ }).click();
    await page.getByRole('option', { name: /PingMessage/ }).click();
    await screenshot('websocket-request-models');
    await requestModelDialog.getByRole('button', { name: 'Save changes' }).click();
    await expectText('Successfully updated the request models of route ping.');
    await page.getByRole('row', { name: /ping/ }).getByText('PingMessage').waitFor();

    log('Check the stage URL');
    await page.getByRole('link', { name: 'Stages', exact: true }).click();
    await page.waitForURL(/\/stages$/);
    await page
      .getByRole('row', { name: /production/ })
      .getByText(/^wss:\/\//)
      .waitFor();

    log('Turn on access logging');
    await api('POST', '/cloudwatch/log-groups', { name: accessLogGroup });
    await page
      .getByRole('row', { name: /production/ })
      .getByRole('radio')
      .click();
    await page.getByRole('button', { name: 'Edit access logging' }).click();
    const accessLogDialog = page.getByRole('dialog');
    await accessLogDialog.getByRole('checkbox', { name: /Turn on/ }).check();
    const destinationField = accessLogDialog.getByRole('combobox', { name: /Log destination/ });
    await destinationField.fill(accessLogGroup);
    await destinationField.press('Escape');
    await accessLogDialog.getByRole('button', { name: 'Use the CLF format' }).click();
    await accessLogDialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expectText('Successfully updated the access logging of stage production.');
    await page
      .getByRole('row', { name: /production/ })
      .getByRole('link', { name: accessLogGroup })
      .waitFor();
    await screenshot('websocket-stages');

    log('Open the stage metrics');
    await page.getByRole('link', { name: 'Metrics', exact: true }).click();
    await page.waitForURL(/\/metrics$/);
    await page.getByRole('heading', { name: 'Stage metrics' }).waitFor();
    await page.getByRole('region', { name: 'Message count (sum)' }).waitFor();
    await screenshot('websocket-metrics');

    log(`Add the production stage to usage plan ${usagePlanName}`);
    await openPage('/apigateway/usage-plans/create');
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill(usagePlanName);
    await page.getByRole('button', { name: 'Add API stage' }).click();
    await chooseOption(/^API/, new RegExp(webSocketName));
    await chooseOption(/^Stage/, 'production');
    await page.getByRole('button', { name: 'Create usage plan' }).click();
    await page.waitForURL((url) => !url.pathname.endsWith('/create'));
    await expectText(`Successfully created usage plan ${usagePlanName}.`);
    created.usagePlanId = new URL(page.url()).pathname.split('/').pop() ?? null;
    await page.getByRole('link', { name: webSocketName }).click();
    await page.waitForURL(/\/apis\/websocket\/[^/]+\/stages$/);
    // A plan holds its stages, so it goes before the API
    await api('DELETE', `/apigateway/usage-plans/${created.usagePlanId}`);
    created.usagePlanId = null;

    log('Edit the API details');
    await page.getByRole('link', { name: 'API settings', exact: true }).click();
    await page.waitForURL(/\/settings$/);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    const editDialog = page.getByRole('dialog');
    await editDialog.getByRole('textbox', { name: 'Description' }).fill('Smoke test');
    await chooseOption(/^API key selection expression/, /usageIdentifierKey/);
    await editDialog.getByRole('button', { name: 'Save changes' }).click();
    await expectText(`Successfully updated API ${webSocketName}.`);
    await page.getByText('$context.authorizer.usageIdentifierKey').waitFor();
    await screenshot('websocket-settings');

    log('Delete the WebSocket API');
    await page.getByRole('button', { name: 'Delete API' }).click();
    const deleteDialog = page.getByRole('dialog');
    await deleteDialog.getByRole('textbox').fill('confirm');
    await deleteDialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.waitForURL(/\/apigateway\/apis$/);
    created.webSocketApiId = null;

    log('Create the example REST API');
    await openPage('/apigateway/apis/create/rest?type=example');
    await page.getByRole('radio', { name: /Example API/ }).waitFor();
    await page.getByRole('button', { name: 'Create API' }).click();
    await page.waitForURL(/\/apigateway\/apis\/rest\/[^/]+\/resources$/);
    created.restApiId = apiIdOf(page);
    await expectText('Successfully imported REST API Pets example');
    await page.getByText('/pets', { exact: true }).first().waitFor();
    await screenshot('example-rest-api');

    log(`Import HTTP API ${importedName}`);
    await openPage('/apigateway/apis/create/http/import');
    await setEditorText(HTTP_DEFINITION);
    await page.getByRole('button', { name: 'Import API' }).click();
    await page.waitForURL(/\/apigateway\/apis\/http\/[^/]+\/routes/);
    created.httpApiId = apiIdOf(page);
    await expectText(`Successfully imported API ${importedName}`);
    await page.getByText('/orders').first().waitFor();
    await screenshot('imported-http-api');
    failOnCloudscapeWarnings(cloudscapeWarnings);
  },
  async cleanUp() {
    if (created.usagePlanId) {
      await api('DELETE', `/apigateway/usage-plans/${created.usagePlanId}`).catch(() => {});
    }
    await api('DELETE', `/cloudwatch/log-groups/${encodeURIComponent(accessLogGroup)}`).catch(
      () => {},
    );
    if (created.webSocketApiId) {
      await api('DELETE', `/apigateway/http-apis/${created.webSocketApiId}`).catch(() => {});
    }
    if (created.httpApiId) {
      await api('DELETE', `/apigateway/http-apis/${created.httpApiId}`).catch(() => {});
    }
    if (created.restApiId) {
      await api('DELETE', `/apigateway/rest-apis/${created.restApiId}`).catch(() => {});
    }
  },
});
