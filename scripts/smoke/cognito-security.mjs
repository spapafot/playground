// Browser smoke test for the security pages of a Cognito user pool: the switch to the Plus plan,
// AWS WAF, threat protection of the pool and of an app client, the export of user activity logs,
// the encryption key and a replica. Needs the API, the web dev server and the emulator running.
// Everything it creates is deleted at the end; the KMS key stays "Pending deletion" for 7 days.
// Usage: node scripts/smoke/cognito-security.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_ENDPOINT (default https://127.0.0.1:9297), EMULATOR_DIR
// (default ~/.aws/emulator).
import { readFileSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import {
  CreateWebACLCommand,
  DeleteWebACLCommand,
  GetWebACLCommand,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { NodeHttpHandler } from '@smithy/node-http-handler';

import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const name = `lc-cog-sec-${uniqueSuffix()}`;
const logGroup = `/aws/vendedlogs/${name}`;
const NARROW_WIDTH = 1024;
const REPLICA_SELECT = /^Select an AWS Region to create replica user pool/;
const ids = { pool: '', client: '', webAcl: '', key: '' };

/** The web ACL comes from the SDK: the smoke test of AWS WAF covers creating one. */
function createWafClient() {
  const directory = path.join(
    process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
    new URL(EMULATOR_ENDPOINT).port,
  );
  const credentials = readFileSync(path.join(directory, 'emulator_credentials'), 'utf8');
  const value = (key) => new RegExp(`${key}\\s*=\\s*(\\S+)`).exec(credentials)?.[1];
  return new WAFV2Client({
    endpoint: EMULATOR_ENDPOINT,
    region: 'us-east-1',
    credentials: {
      accessKeyId: value('aws_access_key_id'),
      secretAccessKey: value('aws_secret_access_key'),
    },
    requestHandler: new NodeHttpHandler({
      httpsAgent: new https.Agent({ ca: readFileSync(path.join(directory, 'ca.pem')) }),
    }),
  });
}

const waf = createWafClient();

async function createResources() {
  const { userPool } = await (
    await api('POST', '/cognito/user-pools/setup', {
      applicationType: 'spa',
      applicationName: name,
      signInIdentifiers: ['email'],
      selfRegistration: true,
      requiredAttributes: [],
    })
  ).json();
  ids.pool = userPool.id;
  const { appClients } = await (
    await api('GET', `/cognito/user-pools/${ids.pool}/app-clients`)
  ).json();
  ids.client = appClients[0].clientId;
  const { Summary } = await waf.send(
    new CreateWebACLCommand({
      Name: name,
      Scope: 'REGIONAL',
      DefaultAction: { Allow: {} },
      VisibilityConfig: {
        SampledRequestsEnabled: false,
        CloudWatchMetricsEnabled: false,
        MetricName: name,
      },
    }),
  );
  ids.webAcl = Summary.Id;
  await api('POST', '/cloudwatch/log-groups', { name: logGroup });
}

/** The key with a policy that lets Cognito use it. */
async function createKey() {
  const allow = (principal, actions) => ({
    Effect: 'Allow',
    Principal: principal,
    Action: actions,
    Resource: '*',
  });
  const policy = JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      allow({ AWS: 'arn:aws:iam::000000000000:root' }, ['kms:*']),
      allow({ Service: 'cognito-idp.amazonaws.com' }, ['kms:DescribeKey', 'kms:Decrypt']),
    ],
  });
  const { key } = await (await api('POST', '/kms/keys', { alias: name, policy })).json();
  ids.key = key.keyId;
  return key.arn;
}

async function walk({ page, log, openPage, screenshot, expectText, chooseOption }) {
  const pool = `/cognito/user-pools/${ids.pool}`;
  const heading = (title) => page.getByRole('heading', { level: 1, name: title }).waitFor();
  const save = () => page.getByRole('button', { name: 'Save changes' }).click();

  log('Switch to the Plus plan');
  await openPage(`${pool}/security/log-streaming`);
  await expectText('to export user activity logs!');
  await openPage(`${pool}/security/threat-protection`);
  await expectText('Protect against unsafe passwords');
  await screenshot('plus-plan-offer');
  await page.getByRole('button', { name: 'Switch to Plus', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Switch to Plus' }).click();
  await page.getByRole('button', { name: 'Edit enforcement mode' }).waitFor();

  log('Enforcement mode');
  await page.getByRole('button', { name: 'Edit enforcement mode' }).click();
  await heading('Edit enforcement mode');
  await page
    .getByRole('radiogroup', { name: 'Standard authentication' })
    .getByRole('radio', { name: /Full function/ })
    .check();
  await screenshot('edit-enforcement-mode');
  await save();
  await expectText(/^Enforcement mode for user pool .* updated\.$/);

  log('Risk responses');
  await page.getByRole('button', { name: 'Edit risk responses' }).click();
  await heading('Edit risk responses');
  for (const group of ['Compromised credentials', 'Adaptive authentication']) {
    await page
      .getByRole('radiogroup', { name: `${group} configuration` })
      .getByRole('radio', { name: 'Custom' })
      .check();
  }
  await page.getByRole('checkbox', { name: 'Sign-up' }).uncheck();
  await chooseOption(/Low risk/, /Allow sign-in/);
  await chooseOption(/Medium risk/, /Optional MFA/);
  await page.getByRole('button', { name: 'Add always-block range' }).click();
  await page.getByLabel('Always-block range 1').fill('203.0.113.0/24');
  await screenshot('edit-risk-responses');
  await save();
  await expectText(/^Risk responses for user pool .* updated\.$/);
  await expectText('203.0.113.0/24');
  await expectText('Sign-in, Password change');
  await screenshot('threat-protection');

  log('Threat protection of an app client');
  await openPage(`${pool}/applications/app-clients/${ids.client}`);
  await expectText('This app client uses the risk responses of its user pool.');
  await page.getByRole('button', { name: 'Edit threat protection' }).click();
  await page.getByRole('radio', { name: 'Use settings for this app client' }).check();
  await page.getByLabel('Always-block range 1').fill('198.51.100.0/24');
  await screenshot('edit-client-threat-protection');
  await save();
  await expectText(/^Threat protection of .* updated\.$/);
  await expectText('198.51.100.0/24');
  await screenshot('client-threat-protection');

  log('Export user activity logs');
  await openPage(`${pool}/security/log-streaming`);
  await page.getByRole('button', { name: 'Edit user activity log export' }).click();
  await page.getByRole('checkbox', { name: 'Activate user activity log export' }).check();
  await page.getByRole('button', { name: /^CloudWatch log group/ }).click();
  await page.getByRole('option', { name: logGroup }).click();
  await screenshot('edit-log-streaming');
  await save();
  await expectText(/^User activity log export for user pool .* updated\.$/);
  await page.getByRole('link', { name: logGroup }).waitFor();
  await screenshot('log-streaming');

  log('AWS WAF');
  await openPage(`${pool}/security/aws-waf`);
  await expectText('Inactive');
  await screenshot('aws-waf-inactive');
  await page.getByRole('button', { name: 'Edit AWS WAF' }).click();
  await page.getByRole('checkbox', { name: 'Use AWS WAF with your user pool' }).check();
  await chooseOption(/AWS WAF web ACL/, name);
  await screenshot('edit-aws-waf');
  await save();
  await expectText(/^AWS WAF settings for user pool .* updated\.$/);
  await page.getByText(name, { exact: true }).last().waitFor();
  await screenshot('aws-waf-active');

  log('Encryption at rest');
  const keyArn = await createKey();
  await openPage(`${pool}/settings/user-pool-security`);
  await page.getByRole('button', { name: 'Edit encryption at rest' }).click();
  await page.getByRole('radio', { name: /Customer managed key/ }).check();
  await page.getByRole('combobox', { name: 'AWS KMS key' }).fill(name);
  await page.getByRole('option').filter({ hasText: keyArn }).click();
  await page.getByRole('button', { name: 'Key policy statement for Cognito' }).click();
  await screenshot('edit-encryption');
  await save();
  await expectText(/^Encryption at rest for user pool .* updated\.$/);
  await expectText(keyArn);
  await screenshot('user-pool-security');

  log('Create, activate, deactivate and delete a replica');
  const defaultViewport = page.viewportSize();
  await openPage(`/cognito/user-pools/${ids.pool}/settings/multi-region-replication`);
  await expectText(/AWS needs a multi-Region key/);
  await page.setViewportSize({ ...defaultViewport, width: NARROW_WIDTH });
  const create = page.getByRole('button', { name: 'Create', exact: true });
  const { width, height } = await create.boundingBox();
  if (height > width) throw new Error('The text of the button "Create" breaks.');
  await screenshot('replication-narrow');
  await page.setViewportSize(defaultViewport);
  await chooseOption(REPLICA_SELECT, /Europe \(Ireland\)/);
  await create.click();
  const row = page.getByRole('row', { name: /eu-west-1/ });
  await row.getByText('Inactive', { exact: true }).waitFor();
  await row.getByRole('radio').check();
  await page.getByRole('button', { name: 'Activate', exact: true }).click();
  await row.getByText('Active', { exact: true }).waitFor();
  await screenshot('replication');
  await page.getByRole('button', { name: 'Deactivate', exact: true }).click();
  await row.getByText('Inactive', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await row.waitFor({ state: 'detached' });
}

async function cleanUp() {
  // Cognito keeps a pool that has a domain, and the setup made one
  await api('DELETE', `/cognito/user-pools/${ids.pool}/domain`);
  // Deleting the pool takes the web ACL off it, so the web ACL can be deleted too
  await api('DELETE', `/cognito/user-pools/${ids.pool}`);
  if (ids.webAcl) {
    const webAcl = { Name: name, Id: ids.webAcl, Scope: 'REGIONAL' };
    const { LockToken } = await waf.send(new GetWebACLCommand(webAcl));
    await waf.send(new DeleteWebACLCommand({ ...webAcl, LockToken }));
  }
  await api('DELETE', `/cloudwatch/log-groups/${encodeURIComponent(logGroup)}`);
  if (ids.key) {
    await api('DELETE', `/kms/aliases/${name}`);
    await api('POST', `/kms/keys/${ids.key}/deletion`, { pendingWindowInDays: 7 });
  }
}

await createResources();
await runSmoke({
  name: 'cognito-security',
  warmUpPaths: [
    'security/threat-protection',
    'security/threat-protection/edit/risk-responses',
    'security/log-streaming/edit/user-activity-logs',
    'security/aws-waf/edit/acl',
    'settings/user-pool-security/edit/encryption-at-rest',
    'settings/multi-region-replication',
  ].map((section) => `/cognito/user-pools/${ids.pool}/${section}`),
  walk,
  cleanUp,
});
