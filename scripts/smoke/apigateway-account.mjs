// Browser smoke test for the account-level API Gateway pages: usage plans, API keys, client
// certificates, AgentCore targets, custom domain names and domain name access associations.
// Needs the API, the web dev server and the emulator running.
// Usage: node scripts/smoke/apigateway-account.mjs [screenshot directory]
//
// It imports a REST API with a stage, adds it to a new usage plan and an API key, generates a
// client certificate and offers the stage to an AgentCore gateway as a target, all through the
// pages, then deletes everything it created. Adding a domain name needs a certificate imported
// into ACM, which Playground cannot do, so it only checks the form's mutual TLS fields.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const apiName = `lc-apigw-smoke-acct-${suffix}`;
const planName = `lc-apigw-smoke-plan-${suffix}`;
const keyName = `lc-apigw-smoke-key-${suffix}`;
const gatewayName = `lc-apigw-smoke-gw-${suffix}`;
const targetName = `smoke-${suffix}`;
const certificateDescription = `lc-apigw-smoke-cert-${suffix}`;
const STAGE_NAME = 'prod';
const TARGET_READY_ATTEMPTS = 20;
const TARGET_POLL_MS = 500;
const DEFINITION = JSON.stringify({
  openapi: '3.0.1',
  info: { title: apiName, version: '1' },
  paths: {
    '/pets': {
      get: {
        responses: { 200: { description: 'The pets' } },
        'x-amazon-apigateway-integration': {
          type: 'mock',
          requestTemplates: { 'application/json': '{"statusCode": 200}' },
        },
      },
    },
  },
});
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

/** What the walk created, so clean-up deletes it even when a step fails. */
const created = {
  restApiId: null,
  usagePlanId: null,
  apiKeyId: null,
  certificateId: null,
  gatewayId: null,
  target: null,
};

function lastPathSegment(page) {
  return decodeURIComponent(new URL(page.url()).pathname.split('/').pop() ?? '');
}

async function waitForTargetReady(page) {
  for (let attempt = 0; attempt < TARGET_READY_ATTEMPTS; attempt += 1) {
    const { targets } = await (await api('GET', '/apigateway/agentcore-targets')).json();
    const target = targets.find((item) => item.name === targetName);
    if (target?.status === 'READY') return target;
    await page.waitForTimeout(TARGET_POLL_MS);
  }
  throw new Error(`Target ${targetName} did not become ready.`);
}

await runSmoke({
  name: 'apigateway-account',
  warmUpPaths: [
    '/apigateway/usage-plans',
    '/apigateway/usage-plans/create',
    '/apigateway/api-keys',
    '/apigateway/api-keys/create',
    '/apigateway/client-certificates',
    '/apigateway/agentcore-targets',
    '/apigateway/agentcore-targets/create',
    '/apigateway/domain-names',
    '/apigateway/domain-names/create',
    '/apigateway/domain-name-access-associations',
  ],
  async walk({ page, log, openPage, screenshot, expectText, chooseOption, confirmDeletion }) {
    const cloudscapeWarnings = collectCloudscapeWarnings(page, log);
    const imported = await (
      await api('POST', '/apigateway/imports/rest', {
        body: DEFINITION,
        endpointType: 'REGIONAL',
        failOnWarnings: true,
      })
    ).json();
    created.restApiId = imported.restApi.id;
    await api('POST', `/apigateway/rest-apis/${created.restApiId}/deployments`, {
      stageName: STAGE_NAME,
      description: '',
    });
    const { gateway } = await (
      await api('POST', '/bedrock-agentcore/gateways', {
        name: gatewayName,
        roleArn: `arn:aws:iam::000000000000:role/${gatewayName}`,
        authorizer: { type: 'AWS_IAM' },
      })
    ).json();
    created.gatewayId = gateway.id;

    log(`Create usage plan ${planName}`);
    await openPage('/apigateway/usage-plans/create');
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill(planName);
    await page.getByRole('button', { name: 'Add API stage' }).click();
    await chooseOption(/^API/, new RegExp(apiName));
    await chooseOption(/^Stage/, STAGE_NAME);
    await page.getByRole('button', { name: 'Create usage plan' }).click();
    await page.waitForURL((url) => !url.pathname.endsWith('/create'));
    await expectText(`Successfully created usage plan ${planName}.`);
    created.usagePlanId = lastPathSegment(page);
    await screenshot('usage-plan');

    log(`Create API key ${keyName}`);
    await openPage('/apigateway/api-keys/create');
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill(keyName);
    await page.getByRole('button', { name: 'Create API key' }).click();
    await page.waitForURL((url) => !url.pathname.endsWith('/create'));
    await expectText(`Successfully created API key ${keyName}.`);
    created.apiKeyId = lastPathSegment(page);
    await page.getByRole('button', { name: 'Add to usage plan' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Usage plan/ })
      .click();
    await page.getByRole('option', { name: new RegExp(planName) }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Add to usage plan' }).click();
    await page.getByRole('link', { name: planName }).waitFor();
    await screenshot('api-key');

    log('Generate a client certificate');
    await openPage('/apigateway/client-certificates');
    await page.getByRole('button', { name: 'Generate certificate' }).click();
    const certificateDialog = page.getByRole('dialog');
    await certificateDialog.getByRole('textbox').first().fill(certificateDescription);
    await certificateDialog.getByRole('button', { name: 'Generate certificate' }).click();
    await expectText('Successfully generated client certificate');
    const { clientCertificates } = await (
      await api('GET', '/apigateway/client-certificates')
    ).json();
    created.certificateId =
      clientCertificates.find((item) => item.description === certificateDescription)?.id ?? null;
    await screenshot('client-certificates');

    log('Delete the client certificate from its page');
    await openPage(`/apigateway/client-certificates/${created.certificateId}`);
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await confirmDeletion();
    await page.waitForURL(/\/apigateway\/client-certificates$/);
    await expectText(`Client certificate ${created.certificateId} was deleted.`);
    created.certificateId = null;

    log(`Create AgentCore target ${targetName}`);
    await openPage('/apigateway/agentcore-targets/create');
    await chooseOption(/^Gateway/, new RegExp(gatewayName));
    await page.getByPlaceholder('pets-tools').fill(targetName);
    await chooseOption(/^API/, new RegExp(apiName));
    await chooseOption(/^Stage/, STAGE_NAME);
    await page.getByRole('textbox', { name: 'Path 1' }).fill('/pets');
    await page.getByRole('button', { name: 'Create target' }).click();
    await expectText(`Successfully created target ${targetName}.`);
    created.target = await waitForTargetReady(page);
    await openPage('/apigateway/agentcore-targets');
    await page
      .getByRole('row', { name: new RegExp(targetName) })
      .getByText('GET /pets')
      .waitFor();
    await screenshot('agentcore-targets');

    log('Delete the AgentCore target');
    await page.getByRole('radio', { name: new RegExp(targetName) }).check();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await confirmDeletion();
    await expectText(`Target ${targetName} was deleted.`);
    created.target = null;

    log('Open the custom domain pages and check the mutual TLS fields');
    await openPage('/apigateway/domain-names');
    await page.getByRole('button', { name: 'Add domain name' }).click();
    await page.waitForURL(/\/apigateway\/domain-names\/create$/);
    await page.getByRole('checkbox', { name: /Mutual TLS authentication/ }).check();
    await page.getByRole('textbox', { name: 'Truststore URI' }).fill('bucket/truststore.pem');
    await page.getByRole('button', { name: 'Add domain name' }).click();
    await expectText('Enter an S3 URI such as s3://bucket-name/truststore.pem.');
    await expectText('Choose an ownership verification certificate.');
    await screenshot('mutual-tls-fields');
    await openPage('/apigateway/domain-name-access-associations');
    await page.getByRole('button', { name: 'Create association' }).waitFor();
    await screenshot('access-associations');
    failOnCloudscapeWarnings(cloudscapeWarnings);
  },
  async cleanUp() {
    const { target, gatewayId } = created;
    if (target) {
      await api(
        'DELETE',
        `/apigateway/agentcore-targets/${target.gatewayId}/${target.targetId}`,
      ).catch(() => {});
    }
    if (created.apiKeyId)
      await api('DELETE', `/apigateway/api-keys/${created.apiKeyId}`).catch(() => {});
    if (created.usagePlanId) {
      await api('DELETE', `/apigateway/usage-plans/${created.usagePlanId}`).catch(() => {});
    }
    if (created.certificateId) {
      await api('DELETE', `/apigateway/client-certificates/${created.certificateId}`).catch(
        () => {},
      );
    }
    if (created.restApiId) {
      await api('DELETE', `/apigateway/rest-apis/${created.restApiId}`).catch(() => {});
    }
    // The gateway refuses deletion while its target is still being deleted
    for (let attempt = 0; gatewayId && attempt < TARGET_READY_ATTEMPTS; attempt += 1) {
      const response = await api('DELETE', `/bedrock-agentcore/gateways/${gatewayId}`).catch(
        () => null,
      );
      if (response) break;
      await new Promise((resolve) => setTimeout(resolve, TARGET_POLL_MS));
    }
  },
});
