// Browser smoke test for the consent portals of Bedrock AgentCore. It creates a portal for a gateway
// and an OAuth client on Outbound Auth, changes its scopes and deletes it. Needs the emulator, the
// API and the web server.
// Usage: node scripts/smoke/agentcore-consent-portals.mjs [screenshot directory]
import { expectTitle } from './lib/expect-title.mjs';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const portalName = `lc-ac-portal-${suffix}`;
const gatewayName = `lc-ac-portal-gw-${suffix}`;
const openGatewayName = `lc-ac-portal-open-${suffix}`;
const clientName = `lc-ac-portal-idp-${suffix}`;
const gatewayRoleName = `lc-ac-portal-gw-${suffix}`;
const roleName = `lc-ac-portal-${suffix}`;
const DISCOVERY_URL = 'https://idp.example.com/.well-known/openid-configuration';
const API_PATH = '/bedrock-agentcore';
const PAGE_PATH = '/bedrock-agentcore/outbound-auth';
const SETTLING_STATUS = /ING$/;
const POLL_INTERVAL_MS = 500;
const POLL_ATTEMPTS = 40;

async function read(path) {
  return (await api('GET', `${API_PATH}${path}`)).json();
}

async function create(path, body) {
  const response = await api('POST', `${API_PATH}${path}`, body);
  if (response.status !== 201) throw new Error(`POST ${path}: ${await response.text()}`);
  return response.json();
}

async function waitUntil(isDone) {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    if (await isDone()) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function createGateways() {
  const { role } = await create('/service-roles', { roleName: gatewayRoleName });
  const authorizers = {
    [gatewayName]: {
      type: 'CUSTOM_JWT',
      discoveryUrl: DISCOVERY_URL,
      allowedClients: ['lc-client'],
    },
    [openGatewayName]: { type: 'AWS_IAM' },
  };
  for (const [name, authorizer] of Object.entries(authorizers)) {
    await create('/gateways', { name, roleArn: role.arn, authorizer });
  }
  await create('/oauth2-credential-providers', {
    name: clientName,
    vendor: 'CustomOauth2',
    clientId: 'lc-client',
    clientSecret: 'lc-smoke-secret',
    discoveryUrl: DISCOVERY_URL,
  });
}

async function creation({ page, log, openPage, screenshot, expectText, chooseOption }) {
  log('Create a consent portal for a gateway');
  await openPage(PAGE_PATH);
  await page.getByText(/no user can sign in or give consent there/).waitFor();
  await page.getByRole('button', { name: 'Create portal' }).click();
  // The list has a column header "Gateway"
  await page.getByRole('heading', { level: 1, name: 'Create consent portal' }).waitFor();
  await page.getByRole('button', { name: /^Gateway/ }).click();
  await page
    .getByRole('option', { name: new RegExp(`^${openGatewayName}`), disabled: true })
    .waitFor();
  await page.getByRole('option', { name: new RegExp(`^${gatewayName}`) }).click();
  await page.getByPlaceholder('Enter a name').fill(portalName);
  await chooseOption(/^IdP credential provider/, clientName);
  await page.getByRole('textbox', { name: 'Audience' }).fill('shop');
  await page.getByRole('textbox', { name: 'Service role name' }).fill(roleName);
  await screenshot('consent-portal-create');
  await page.getByRole('button', { name: 'Create portal' }).click();
  await expectText(`Consent portal ${portalName} created.`);
  await expectTitle(page, portalName);
}

async function change({ page, log, screenshot, expectText }) {
  log('Ask for one more scope');
  // The page refreshes itself until the service is ready
  await page.getByRole('button', { name: 'Edit', exact: true, disabled: false }).click();
  await page.getByRole('textbox', { name: 'Scopes' }).fill('openid\nemail');
  await screenshot('consent-portal-edit');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(`Consent portal ${portalName} updated.`);
  await page.getByText('openid, email', { exact: true }).waitFor();
  await page.getByText('Active', { exact: true }).waitFor();
  await screenshot('consent-portal-details');
}

async function deletion({ page, log, openPage, screenshot, expectText, confirmDeletion }) {
  log('Delete the consent portal on Outbound Auth');
  await openPage(PAGE_PATH);
  await page.getByRole('radio', { name: `Select ${portalName}` }).check();
  await screenshot('consent-portals');
  await page.getByRole('button', { name: 'Delete consent portal', disabled: false }).click();
  await confirmDeletion();
  await expectText(`Consent portal ${portalName} was deleted.`);
}

async function walk(helpers) {
  await createGateways();
  await creation(helpers);
  await change(helpers);
  await deletion(helpers);
}

async function removeByName(listPath, key, names) {
  await waitUntil(async () => {
    const own = (await read(listPath))[key].filter(({ name }) => names.includes(name));
    // The service refuses to delete a resource that it still works on
    for (const { id } of own.filter(({ status }) => !SETTLING_STATUS.test(status))) {
      await api('DELETE', `${API_PATH}${listPath}/${id}`);
    }
    return own.length === 0;
  });
}

async function cleanUp() {
  await removeByName('/consent-portals', 'consentPortals', [portalName]);
  await removeByName('/gateways', 'gateways', [gatewayName, openGatewayName]);
  await api('DELETE', `${API_PATH}/oauth2-credential-providers/${clientName}`);
  for (const name of [roleName, gatewayRoleName]) await api('DELETE', `/iam/roles/${name}`);
}

await runSmoke({
  name: 'agentcore-consent-portals',
  warmUpPaths: [PAGE_PATH, `${PAGE_PATH}/consent-portals/create`],
  walk,
  cleanUp,
});
