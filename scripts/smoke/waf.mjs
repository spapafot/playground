// Browser smoke test for WAF: a web ACL that protects a load balancer, its side panels with their
// addresses, rules that block and count, a changed rule with an own response, the order of the
// rules, a rule of several statements, the dashboard with sampled requests, logging, an IP set, a
// regex pattern set and a rule group that the web ACL uses. Uses the installed Microsoft Edge.
// Needs the emulator, the API and the web dev server running.
// Usage: node scripts/smoke/waf.mjs [screenshot-dir]
// Env: PLAYGROUND_WEB_URL, PLAYGROUND_API_URL, and EMULATOR_DIR and EMULATOR_ENDPOINT for the
// subnets, which are read from the emulator itself.
import { DescribeSubnetsCommand } from '@aws-sdk/client-ec2';

import { createEmulatorEc2Client } from './lib/emulator-clients.mjs';
import { expectTitle } from './lib/expect-title.mjs';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const POLL_INTERVAL_MS = 1000;
const POLL_ATTEMPTS = 30;
/** Cloudscape's drag and drop misses keys that follow each other faster than anybody types. */
const KEY_PAUSE_MS = 200;
const LIST = '/waf/web-acls';
const OWN_STATUS = 418;
const OWN_BODY = 'Not from this shop';

const suffix = uniqueSuffix();
const aclName = `pg-waf-${suffix}`;
const loadBalancerName = `pg-waf-${suffix}`;
const ipSetName = `pg-waf-ips-${suffix}`;
const patternSetName = `pg-waf-regex-${suffix}`;
const ruleGroupName = `pg-waf-group-${suffix}`;
const logGroupName = `aws-waf-logs-pg-waf-${suffix}`;

let shopUrl = '';

async function pollFor(description, read) {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const value = await read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`${description} did not happen in ${POLL_ATTEMPTS} seconds`);
}

async function readLoadBalancer() {
  const response = await api('GET', `/ec2/load-balancers/elbv2/${loadBalancerName}`);
  return response.ok ? (await response.json()).loadBalancer : null;
}

/** An internal address would do too: the emulator serves both on this machine. */
async function createLoadBalancer() {
  const { Subnets: subnets = [] } = await createEmulatorEc2Client().send(
    new DescribeSubnetsCommand({ Filters: [{ Name: 'default-for-az', Values: ['true'] }] }),
  );
  await api('POST', '/ec2/load-balancers', {
    name: loadBalancerName,
    type: 'application',
    scheme: 'internet-facing',
    ipAddressType: 'ipv4',
    subnetIds: subnets.slice(0, 2).map(({ SubnetId: id }) => id),
    listeners: [
      {
        protocol: 'HTTP',
        port: 80,
        action: {
          type: 'fixed-response',
          statusCode: '200',
          contentType: 'text/plain',
          messageBody: 'shop',
        },
      },
    ],
  });
  await pollFor(
    'The start of the load balancer',
    async () => (await readLoadBalancer())?.state === 'active',
  );
  const answer = await api('GET', `/ec2/load-balancers/elbv2/${loadBalancerName}/url`);
  shopUrl = (await answer.json()).url;
}

const callShop = (path = '/', headers = {}) => fetch(new URL(path, shopUrl), { headers });

/** The key of a WAF resource in the addresses of the API and the pages. */
async function findKey(collection, listName, name) {
  const items = (await (await api('GET', `/waf/${collection}`)).json())[listName];
  const item = items.find((candidate) => candidate.name === name);
  return item ? `${item.scope === 'REGIONAL' ? 'regional' : 'global'}/${name}/${item.id}` : null;
}

function panelAddress(list, param, key, panel) {
  return `${list}?${param}=${encodeURIComponent(key)}&panel=${panel}`;
}

function expectAddress(page, part) {
  return page.waitForFunction((text) => globalThis.location.href.includes(text), part);
}

async function createWebAcl({ page, log, openPage, screenshot, expectText }) {
  await openPage(`${LIST}/create`);
  await expectTitle(page, 'Create protection pack (web ACL)');
  await page.getByRole('button', { name: 'Add resources' }).click();
  await page.getByRole('menuitem', { name: 'Add regional resources' }).click();
  const dialog = page.getByRole('dialog', { name: 'Select resources to protect' });
  await dialog.getByRole('checkbox', { name: `Select ${loadBalancerName}` }).check();
  await screenshot('choose-resource');
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(aclName);
  await screenshot('create-web-acl');
  await page.getByRole('button', { name: 'Create protection pack (web ACL)' }).last().click();
  await expectText(`Protection pack (web ACL) ${aclName} was created.`);
  await expectAddress(page, `webAcl=regional%2F${aclName}`);
  await page.getByRole('link', { name: 'Manage rules' }).waitFor();
  await screenshot('web-acl-panel');
  log('web ACL created for the load balancer');
}

/** Reload, back button, a link from another page and the close button. */
async function checkPanelAddresses({ page, log, openPage, screenshot }) {
  const manageRules = page.getByRole('link', { name: 'Manage rules' });
  await manageRules.click();
  await expectAddress(page, 'panel=rules');
  await page.reload();
  await page.getByRole('button', { name: 'Add rule' }).waitFor();
  await page.goBack();
  await manageRules.waitFor();
  await page.goForward();
  await page.getByRole('button', { name: 'Add rule' }).waitFor();

  await openPage(LIST);
  await page.getByRole('radio', { name: `Select ${aclName}` }).click();
  await manageRules.waitFor();
  await page.getByRole('button', { name: 'Close panel' }).click();
  await page.waitForFunction(() => globalThis.location.search === '');
  await manageRules.waitFor({ state: 'hidden' });

  const key = await findKey('web-acls', 'webAcls', aclName);
  await openPage(`${LIST}/${key}/dashboard`);
  await page.getByRole('link', { name: aclName }).click();
  await manageRules.waitFor();
  await screenshot('panel-from-dashboard');
  log('panels keep their address');
}

async function addRules({ page, log, openPage, screenshot, expectText, chooseOption }) {
  const key = await findKey('web-acls', 'webAcls', aclName);
  const panel = (name) => panelAddress(LIST, 'webAcl', key, name);
  const addRule = () => page.getByRole('button', { name: 'Add rule', exact: true }).click();

  await openPage(panel('build-rule'));
  await page.getByRole('textbox', { name: 'Rule name' }).fill('block-bad');
  await chooseOption(/Inspect/, 'URI path');
  await page.getByRole('textbox', { name: 'String to match' }).fill('/bad');
  // Leaving with input asks first
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  const question = page.getByRole('dialog', { name: 'Leave page' });
  await screenshot('unsaved-input');
  await question.getByRole('button', { name: 'Cancel' }).click();
  await addRule();
  await page.getByRole('link', { name: 'block-bad' }).waitFor();

  await openPage(panel('add-rate-rule'));
  await page.getByRole('textbox', { name: 'Rule name' }).fill('rate');
  await page.getByRole('spinbutton', { name: 'Rate limit' }).fill('100');
  await screenshot('rate-based-rule');
  await addRule();
  await page.getByRole('link', { name: 'rate', exact: true }).waitFor();

  await openPage(panel('add-ip-rule'));
  await page.getByRole('textbox', { name: 'Rule name' }).fill('office');
  await page.getByRole('checkbox', { name: 'Use existing IP set' }).check();
  await chooseOption(/IP address list/, new RegExp(ipSetName));
  await addRule();
  await page.getByRole('link', { name: 'office', exact: true }).waitFor();
  await screenshot('rules');

  await page.getByRole('link', { name: 'rate', exact: true }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete rate' });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('link', { name: 'block-bad' }).waitFor();
  await page.getByRole('link', { name: 'rate', exact: true }).waitFor({ state: 'hidden' });
  await expectText('office');
  log('rules added and one deleted');

  await pollFor('The block', async () => (await callShop('/bad?x=1')).status === 403);
  if ((await callShop('/good')).status !== 200) throw new Error('A good request was blocked');
  log('the load balancer blocks a request');
}

/** An own response body, and a stored rule that answers with it from now on. */
async function editRule({ page, log, openPage, screenshot, chooseOption }) {
  const key = await findKey('web-acls', 'webAcls', aclName);
  await openPage(panelAddress(LIST, 'webAcl', key, 'response-body'));
  await page.getByRole('textbox', { name: 'Response body object name' }).fill('refusal');
  await page.getByRole('radio', { name: 'Plain text' }).check();
  await page.getByRole('textbox', { name: 'Response body', exact: true }).fill(OWN_BODY);
  await screenshot('response-body');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('link', { name: 'refusal' }).waitFor();

  await openPage(panelAddress(LIST, 'webAcl', key, 'rules'));
  await page.getByRole('link', { name: 'block-bad' }).click();
  await page.getByRole('checkbox', { name: 'Enable' }).check();
  await page.getByRole('textbox', { name: 'Response code' }).fill(String(OWN_STATUS));
  await chooseOption(/^Response body/, 'refusal');
  await screenshot('edit-rule');
  await page.getByRole('button', { name: 'Save rule' }).click();
  await page.getByRole('link', { name: 'office', exact: true }).waitFor();
  await pollFor('The own response', async () => {
    const answer = await callShop('/bad');
    return answer.status === OWN_STATUS && (await answer.text()) === OWN_BODY;
  });
  log('a changed rule answers with an own response');
}

async function readRuleNames() {
  const key = await findKey('web-acls', 'webAcls', aclName);
  const { webAcl } = await (await api('GET', `/waf/web-acls/${key}`)).json();
  return [...webAcl.document.Rules]
    .sort((first, second) => first.Priority - second.Priority)
    .map((rule) => rule.Name);
}

async function changeOrder({ page, log, openPage, screenshot, expectText }) {
  const before = await readRuleNames();
  const aclKey = await findKey('web-acls', 'webAcls', aclName);
  await openPage(panelAddress(LIST, 'webAcl', aclKey, 'rules'));
  await page.getByRole('button', { name: 'Edit rule order' }).click();
  await page
    .getByRole('button', { name: /Drag handle/ })
    .first()
    .focus();
  for (const key of ['Enter', 'ArrowDown', 'Enter']) {
    await page.keyboard.press(key);
    await page.waitForTimeout(KEY_PAUSE_MS);
  }
  await screenshot('rule-order');
  await page.getByRole('button', { name: 'Save rule order' }).click();
  await expectText('The order of the rules was saved.');
  const after = await readRuleNames();
  const expected = [before[1], before[0], ...before.slice(2)];
  if (after.join() !== expected.join()) throw new Error(`The order is ${after.join()}`);
  log('order of the rules changed');
}

/** Blocks /orders for everybody but the client that names itself. */
async function addCombinedRule({ page, log, openPage, screenshot, chooseOption }) {
  const key = await findKey('web-acls', 'webAcls', aclName);
  await openPage(panelAddress(LIST, 'webAcl', key, 'build-rule'));
  await page.getByRole('textbox', { name: 'Rule name' }).fill('only-our-app');
  await chooseOption(/If a request/, /\(AND\)/);
  const statement = (number) => page.getByRole('group', { name: `Statement ${number}` });
  await statement(1)
    .getByRole('button', { name: /^Inspect/ })
    .click();
  await page.getByRole('option', { name: 'URI path' }).click();
  await statement(1).getByRole('textbox', { name: 'String to match' }).fill('/orders');
  await statement(2)
    .getByRole('button', { name: /^Inspect/ })
    .click();
  await page.getByRole('option', { name: 'Single header' }).click();
  await statement(2).getByRole('textbox', { name: 'Header field name' }).fill('x-client');
  await statement(2).getByRole('textbox', { name: 'String to match' }).fill('our-app');
  await statement(2).getByRole('checkbox', { name: 'Negate statement results' }).check();
  await screenshot('and-not-rule');
  await page.getByRole('button', { name: 'Add rule', exact: true }).click();
  await page.getByRole('link', { name: 'only-our-app' }).waitFor();

  await pollFor('The block of AND and NOT', async () => (await callShop('/orders')).status === 403);
  const allowed = await callShop('/orders', { 'x-client': 'our-app' });
  if (allowed.status !== 200) throw new Error('The rule ignores its negated statement');
  log('rule with AND and NOT acts');
}

async function checkDashboard({ page, log, openPage, screenshot, expectText }) {
  const key = await findKey('web-acls', 'webAcls', aclName);
  await openPage(`${LIST}/${key}/dashboard?sampledRequests=open`);
  await expectTitle(page, 'Dashboard');
  await page.getByRole('heading', { name: 'Summary' }).waitFor();
  await page.getByRole('searchbox', { name: 'Search requests' }).fill('/bad');
  await page.getByRole('button', { name: 'Show the request GET /bad?x=1' }).first().click();
  await expectText('block-bad');
  await screenshot('sampled-request');
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Close panel' }).click();
  await page.waitForFunction(() => globalThis.location.search === '');
  await expectText('block-bad - BlockedRequests');
  await screenshot('dashboard');
  log('dashboard shows the counts and a sampled request');
}

async function checkLogging({ page, log, openPage, screenshot, expectText, chooseOption }) {
  const key = await findKey('web-acls', 'webAcls', aclName);
  await api('POST', '/cloudwatch/log-groups', { name: logGroupName });
  await openPage(`${LIST}/${key}/logging`);
  await expectTitle(page, 'Configure logging');
  await page.getByRole('button', { name: 'Enable', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Logging destination' }).click();
  await chooseOption(/Amazon CloudWatch Logs log group/, logGroupName);
  await page.getByRole('checkbox', { name: 'Query string' }).check();
  await page.getByRole('button', { name: 'Add filter' }).click();
  await screenshot('logging-destination');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expectText(`The logging of ${aclName} was saved.`);
  await page.getByRole('link', { name: logGroupName }).waitFor();
  await screenshot('logging');

  await callShop('/bad?token=secret');
  await pollFor('The first log', async () => {
    const path = `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}/streams`;
    const response = await api('GET', path);
    return response.ok && JSON.stringify(await response.json()).includes(aclName);
  });

  await page.getByRole('button', { name: 'Disable', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Logging destination' }).click();
  const dialog = page.getByRole('dialog', { name: 'Disable logging' });
  await dialog.getByRole('button', { name: 'Disable' }).click();
  await expectText(`The logging of ${aclName} was turned off.`);
  log('logging turned on and off');
}

async function createSets({ page, log, openPage, screenshot, expectText }) {
  await openPage('/waf/ip-sets/create');
  await page.getByRole('textbox', { name: 'IP set name' }).fill(ipSetName);
  await page.getByRole('button', { name: 'Bulk' }).click();
  await page.getByRole('textbox', { name: 'IP addresses' }).fill('192.0.2.0/24\n198.51.100.7/32');
  await screenshot('create-ip-set');
  await page.getByRole('button', { name: 'Create IP set' }).click();
  await page.getByRole('heading', { name: ipSetName }).waitFor();
  await expectText('198.51.100.7/32');
  await screenshot('ip-set');

  await openPage('/waf/regex-pattern-sets/create');
  await page.getByRole('textbox', { name: 'Regex pattern set name' }).fill(patternSetName);
  await page.getByRole('button', { name: 'Bulk' }).click();
  await page.getByRole('textbox', { name: 'Regular expressions' }).fill('^/admin');
  await page.getByRole('button', { name: 'Create regex pattern set' }).click();
  await page.getByRole('heading', { name: patternSetName }).waitFor();
  await expectText('^/admin');
  await screenshot('regex-pattern-set');
  log('IP set and regex pattern set created');
}

async function checkRuleGroup(tools) {
  const { page, log, openPage, screenshot, expectText, chooseOption, confirmDeletion } = tools;
  await openPage('/waf/rule-groups?panel=create');
  await page.getByRole('textbox', { name: 'Rule group name' }).fill(ruleGroupName);
  await page.getByRole('spinbutton', { name: 'Capacity' }).fill('50');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  // Goes on with the rules of the new group
  await expectAddress(page, `ruleGroup=regional%2F${ruleGroupName}`);
  await page.getByRole('button', { name: 'Add rule' }).waitFor();
  const key = await findKey('rule-groups', 'ruleGroups', ruleGroupName);
  await openPage(panelAddress('/waf/rule-groups', 'ruleGroup', key, 'build-rule'));
  await page.getByRole('textbox', { name: 'Rule name' }).fill('block-old');
  await chooseOption(/^Inspect/, 'URI path');
  await page.getByRole('textbox', { name: 'String to match' }).fill('/old');
  await page.getByRole('button', { name: 'Add rule', exact: true }).click();
  await page.getByRole('link', { name: 'block-old' }).waitFor();
  await screenshot('rule-group');

  const aclKey = await findKey('web-acls', 'webAcls', aclName);
  await openPage(panelAddress(LIST, 'webAcl', aclKey, 'add-own-group'));
  await page.getByRole('textbox', { name: 'Rule name' }).fill('shared');
  await chooseOption(/^Rule group/, new RegExp(ruleGroupName));
  await expectText('block-old');
  await screenshot('own-group-in-web-acl');
  await page.getByRole('button', { name: 'Add rule', exact: true }).click();
  const sharedRule = page.getByRole('link', { name: 'shared', exact: true });
  await sharedRule.waitFor();
  await pollFor('The block of the group', async () => (await callShop('/old')).status === 403);
  log('rule of a rule group acts in the web ACL');

  // A group that is in use can't be deleted
  await sharedRule.click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDeletion();
  await sharedRule.waitFor({ state: 'hidden' });
  await openPage(panelAddress('/waf/rule-groups', 'ruleGroup', key, 'details'));
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDeletion();
  await page.waitForFunction(() => globalThis.location.search === '');
  await expectText('Rule groups');
  log('rule group created and deleted');
}

async function deleteWebAcl({ page, log, openPage, screenshot }) {
  const key = await findKey('web-acls', 'webAcls', aclName);
  await openPage(panelAddress(LIST, 'webAcl', key, 'resources'));
  await page.getByRole('radio', { name: loadBalancerName, exact: true }).click();
  await screenshot('resources');
  await page.getByRole('button', { name: 'Disassociate' }).click();
  const question = page.getByRole('dialog', { name: 'Disassociate resource' });
  await question.getByRole('button', { name: 'Disassociate' }).click();
  await question.waitFor({ state: 'hidden' });
  await pollFor('An open load balancer', async () => (await callShop('/bad')).status === 200);

  await openPage(panelAddress(LIST, 'webAcl', key, 'details'));
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: `Delete ${aclName}` });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.waitForFunction(() => globalThis.location.search === '');
  await page.getByRole('radio', { name: `Select ${aclName}` }).waitFor({ state: 'hidden' });
  log('web ACL deleted');
}

async function walk(tools) {
  await createLoadBalancer();
  await createSets(tools);
  await createWebAcl(tools);
  await checkPanelAddresses(tools);
  await addRules(tools);
  await editRule(tools);
  await changeOrder(tools);
  await addCombinedRule(tools);
  await checkDashboard(tools);
  await checkLogging(tools);
  await checkRuleGroup(tools);
  await deleteWebAcl(tools);
}

async function cleanUp() {
  const steps = [
    // Takes the web ACL off first: it can't be deleted while it protects something
    () => api('DELETE', `/ec2/load-balancers/elbv2/${loadBalancerName}`),
    async () => {
      const key = await findKey('web-acls', 'webAcls', aclName);
      if (key) await api('DELETE', `/waf/web-acls/${key}`);
    },
    async () => {
      const key = await findKey('rule-groups', 'ruleGroups', ruleGroupName);
      if (key) await api('DELETE', `/waf/rule-groups/${key}`);
    },
    async () => {
      const key = await findKey('ip-sets', 'ipSets', ipSetName);
      if (key) await api('DELETE', `/waf/ip-sets/${key}`);
    },
    async () => {
      const key = await findKey('regex-pattern-sets', 'regexPatternSets', patternSetName);
      if (key) await api('DELETE', `/waf/regex-pattern-sets/${key}`);
    },
    () => api('DELETE', `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`),
  ];
  for (const step of steps) {
    await step().catch((error) => console.log(`[waf smoke] clean-up: ${error.message}`));
  }
}

await runSmoke({
  name: 'waf',
  warmUpPaths: [LIST, `${LIST}/create`, '/waf/ip-sets/create', '/waf/rule-groups'],
  walk,
  cleanUp,
});
