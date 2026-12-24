// Browser smoke test for the EC2 Network & Security screens: security groups, key pairs,
// placement groups, network interfaces and Elastic IPs. Needs the API, the web dev server and
// the emulator running. Usage: node scripts/smoke/ec2-network-security.mjs [screenshot directory]
// PLAYGROUND_WEB_URL and PLAYGROUND_API_URL point it at other ports (defaults http://localhost:5173
// and http://127.0.0.1:8787/api).
import { Buffer } from 'node:buffer';
import { generateKeyPairSync } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const STEP_TIMEOUT_MS = 20_000;
// Vite re-bundles its dependencies when a page imports one it has not seen before, and pages
// that are open at that moment fail to load modules until they reload
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const WARM_UP_SETTLE_MS = 1500;
const SUBNET_ZONE = 'us-east-1a';
/** About as long as a person holds the mouse button. */
const PRESS_MS = 150;
const BUTTON_EDGE_PX = 4;

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'ec2-network-security');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const prefix = `lc-ec2-net-smoke-${suffix}`;
const groupName = `${prefix}-sg`;
const keyName = `${prefix}-key`;
const importedKeyName = `${prefix}-imported`;
const placementGroupName = `${prefix}-pg`;
const interfaceDescription = `${prefix}-eni`;
const addressName = `${prefix}-eip`;

const created = { groupId: '', networkInterfaceId: '', allocationId: '' };
const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    if (!isWarmingUp) transientProblems.push(problem);
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

function log(message) {
  console.log(`[ec2-network-security smoke] ${message}`);
}

async function api(method, apiPath, body) {
  const response = await fetch(`${API_URL}${apiPath}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`${method} ${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 ? null : response.json().catch(() => null);
}

async function screenshot(page, label) {
  screenshotIndex += 1;
  const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
  await takePagePicture(page, path.join(screenshotDirectory, fileName));
}

function watchForProblems(page) {
  watchConsole(page, recordProblem);
  page.on('response', (response) => {
    if (response.url().includes('/api/') && response.status() >= 400) {
      const request = response.request();
      recordProblem(`API ${request.method()} ${response.url()} -> ${response.status()}`);
    }
  });
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText ?? 'unknown';
    if (request.url().includes('/api/') && reason !== 'net::ERR_ABORTED') {
      recordProblem(`API request failed: ${request.method()} ${request.url()} (${reason})`);
    }
  });
}

async function openPage(page, url, readyLocator) {
  const transientErrorsBefore = transientErrorCount;
  await page.goto(url);
  try {
    await readyLocator.waitFor();
  } catch (error) {
    if (transientErrorCount === transientErrorsBefore) throw error;
    log(`Dev server re-bundled its dependencies; reloading ${url}`);
    await page.goto(url);
    await readyLocator.waitFor();
  }
}

async function warmUp(page) {
  const paths = [
    '/ec2/security-groups',
    '/ec2/security-groups/create',
    '/ec2/key-pairs',
    '/ec2/key-pairs/create',
    '/ec2/key-pairs/import',
    '/ec2/placement-groups',
    '/ec2/placement-groups/create',
    '/ec2/network-interfaces',
    '/ec2/network-interfaces/create',
    '/ec2/elastic-ips',
    '/ec2/elastic-ips/allocate',
  ];
  log('Warming up the dev server');
  isWarmingUp = true;
  try {
    for (const warmUpPath of paths) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(WARM_UP_SETTLE_MS);
    isWarmingUp = false;
  }
}

async function expectFlash(page, text) {
  await page.getByText(text).first().waitFor({ timeout: STEP_TIMEOUT_MS });
}

async function expectTitle(page, title) {
  await page.waitForFunction((expected) => globalThis.document.title === expected, title);
}

function heading(page, name) {
  return page.getByRole('heading', { level: 1, name });
}

async function chooseOption(page, selectLabel, optionText) {
  await page.getByRole('button', { name: selectLabel }).first().click();
  await page.getByRole('option', { name: optionText }).first().click();
}

async function selectRow(page, label) {
  await page.getByRole('checkbox', { name: `Select ${label}` }).check();
}

async function clickAction(page, actionText) {
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: actionText, exact: true }).click();
}

/** An OpenSSH "ssh-ed25519 AAAA..." line: the key type and the raw key, length-prefixed. */
function openSshPublicKey() {
  const { publicKey } = generateKeyPairSync('ed25519');
  const rawKey = Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url');
  const field = (value) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(value.length);
    return Buffer.concat([length, value]);
  };
  const blob = Buffer.concat([field(Buffer.from('ssh-ed25519')), field(rawKey)]);
  return `ssh-ed25519 ${blob.toString('base64')} smoke`;
}

async function createSecurityGroup(page) {
  log(`Create security group ${groupName}`);
  await openPage(page, `${BASE_URL}/ec2/security-groups`, heading(page, /Security Groups/));
  await expectTitle(page, 'Security Groups | EC2 | us-east-1');
  await page.getByRole('link', { name: /^sg-/ }).first().waitFor();
  await screenshot(page, 'security-groups-list');
  await page.getByRole('button', { name: 'Create security group' }).first().click();
  await heading(page, 'Create security group').waitFor();
  await page.getByPlaceholder('MyWebServerGroup').fill(groupName);
  await page.getByPlaceholder('Allows SSH access to developers').fill('Playground smoke test');
  await page.getByText('(default)').first().waitFor();
  await page.getByRole('button', { name: 'Add rule' }).first().click();
  await chooseOption(page, 'Inbound rule 1 Type', 'SSH');
  await chooseOption(page, 'Inbound rule 1 Source type', 'Anywhere-IPv4');
  await page.getByText('Rules with source of 0.0.0.0/0').waitFor();
  await screenshot(page, 'create-security-group');
  await page.getByRole('button', { name: 'Create security group', exact: true }).last().click();
  await expectFlash(page, 'was created successfully');
  await page.getByRole('tab', { name: 'Inbound rules' }).waitFor();
  created.groupId = new URL(page.url()).pathname.split('/').pop() ?? '';
  await page.getByRole('cell', { name: 'SSH', exact: true }).waitFor();
  await screenshot(page, 'security-group-detail');
}

/** Adds a Name tag in the open "Manage tags" dialog and saves it. */
async function addNameTag(page, value) {
  const dialog = page.getByRole('dialog', { name: 'Manage tags' });
  await dialog.getByRole('button', { name: 'Add new tag' }).click();
  await dialog.getByPlaceholder('Enter key').fill('Name');
  await dialog.getByPlaceholder('Enter value').fill(value);
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expectFlash(page, 'Tags saved successfully.');
  await dialog.waitFor({ state: 'hidden' });
}

/**
 * One press and release at one point. A button that moves away in between misses the click, which
 * Playwright's own click would hide by being faster than a person.
 */
async function pressLikeAPerson(page, button) {
  await button.scrollIntoViewIfNeeded();
  const box = await button.boundingBox();
  if (!box) throw new Error('The button to press is not visible');
  await page.mouse.move(box.x + box.width / 2, box.y + BUTTON_EDGE_PX);
  await page.mouse.down();
  await page.waitForTimeout(PRESS_MS);
  await page.mouse.up();
}

async function editInboundRules(page) {
  log('Edit inbound rules');
  await page.getByRole('button', { name: 'Edit inbound rules' }).first().click();
  await heading(page, 'Edit inbound rules').waitFor();
  await page.getByRole('button', { name: 'Inbound rule 1 Type' }).waitFor();
  await chooseOption(page, 'Inbound rule 1 Type', 'HTTPS');
  await page.getByRole('button', { name: 'Add rule' }).click();
  await page.getByRole('textbox', { name: 'Inbound rule 2 Port range' }).fill('8000-8100');
  // Inside the rule editor the autosuggest is named by its column label, "Source"
  const source = page.locator('input[aria-label="Inbound rule 2 CIDR selector"]');
  await source.fill('10.0.0.0/16');
  await source.press('Enter');
  await page.getByRole('textbox', { name: 'Inbound rule 2 Description - optional' }).fill('app');
  await screenshot(page, 'edit-inbound-rules');
  await page.getByRole('button', { name: 'Preview changes' }).click();
  const preview = page.getByRole('dialog', { name: 'Preview changes' });
  await preview.getByRole('row', { name: /Modified.*HTTPS/ }).waitFor();
  await preview.getByRole('row', { name: /Added.*8000 - 8100/ }).waitFor();
  await screenshot(page, 'preview-inbound-rules');
  await preview.getByRole('button', { name: 'Save rules' }).click();
  await expectFlash(page, 'Inbound security group rules successfully modified');
  await page.getByRole('cell', { name: 'HTTPS', exact: true }).waitFor();
  await page.getByRole('cell', { name: '8000 - 8100', exact: true }).waitFor();

  log('Save a source that was typed right before the click');
  await page.getByRole('button', { name: 'Edit inbound rules' }).first().click();
  await page.getByRole('button', { name: 'Inbound rule 1 Type' }).waitFor();
  await page.getByRole('button', { name: 'Add rule' }).click();
  await page.getByRole('textbox', { name: 'Inbound rule 3 Port range' }).fill('9000');
  await page
    .locator('input[aria-label="Inbound rule 3 CIDR selector"]')
    .pressSequentially('0.0.0.0/0');
  await pressLikeAPerson(page, page.getByRole('button', { name: 'Save rules' }));
  await page.getByRole('cell', { name: '9000', exact: true }).waitFor();

  log('Tag a rule');
  await page.getByRole('row', { name: /HTTPS/ }).getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Manage tags' }).click();
  await addNameTag(page, 'office');
  await page.getByRole('row', { name: /HTTPS/ }).getByText('office', { exact: true }).waitFor();
  await screenshot(page, 'security-group-after-edit');
}

async function deleteSecurityGroup(page) {
  log('Delete the security group from the list');
  await openPage(page, `${BASE_URL}/ec2/security-groups`, heading(page, /Security Groups/));
  await selectRow(page, created.groupId);
  await page
    .getByRole('region', { name: /Split panel|sg-/ })
    .first()
    .waitFor()
    .catch(() => {});
  await screenshot(page, 'security-groups-split-panel');

  log('Export the rules of the group');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'More export options' }).click();
  await screenshot(page, 'security-groups-export-menu');
  await page
    .getByRole('menuitem', { name: 'Export security groups inbound/outbound rules to CSV' })
    .click();
  const lines = readFileSync(await (await download).path(), 'utf8').split('\r\n');
  const areAllOfGroup = lines.slice(1).every((line) => line.startsWith(`${created.groupId},`));
  if (!areAllOfGroup || !lines.some((line) => line.includes('8000 - 8100'))) {
    throw new Error(`The CSV file does not hold the rules of the group: ${lines.join(' | ')}`);
  }
  await clickAction(page, 'Delete security groups');
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder('delete').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Successfully deleted security group ${created.groupId}`);
  created.groupId = '';
}

async function keyPairs(page) {
  log(`Create key pair ${keyName}`);
  await openPage(page, `${BASE_URL}/ec2/key-pairs/create`, heading(page, 'Create key pair'));
  await page.getByPlaceholder('Enter key pair name').fill(keyName);
  await page.getByRole('radio', { name: 'ED25519' }).check();
  await screenshot(page, 'create-key-pair');
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Create key pair', exact: true }).click(),
  ]);
  if (file.suggestedFilename() !== `${keyName}.pem`) {
    throw new Error(`Unexpected private key file name ${file.suggestedFilename()}`);
  }
  await expectFlash(page, `Successfully created key pair ${keyName}`);
  await page.getByText(keyName, { exact: true }).first().waitFor();

  log(`Import key pair ${importedKeyName}`);
  await clickAction(page, 'Import key pair');
  await heading(page, 'Import key pair').waitFor();
  await page.getByPlaceholder('Enter key pair name').fill(importedKeyName);
  await page.getByPlaceholder('ssh-rsa AAAA...').fill(openSshPublicKey());
  await screenshot(page, 'import-key-pair');
  await page.getByRole('button', { name: 'Import key pair', exact: true }).click();
  await expectFlash(page, `Successfully imported key pair ${importedKeyName}`);
  await screenshot(page, 'key-pairs-list');

  log('Tag the imported key pair');
  await selectRow(page, importedKeyName);
  await clickAction(page, 'Manage tags');
  await addNameTag(page, 'laptop');
  await page.getByRole('checkbox', { name: `Select ${importedKeyName}` }).uncheck();

  log('Delete both key pairs');
  await selectRow(page, keyName);
  await selectRow(page, importedKeyName);
  await clickAction(page, 'Delete');
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder('Delete').fill('Delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, 'Successfully deleted 2 key pairs.');
}

async function placementGroups(page) {
  log(`Create placement group ${placementGroupName}`);
  await openPage(
    page,
    `${BASE_URL}/ec2/placement-groups/create`,
    heading(page, 'Create placement group'),
  );
  await page.getByLabel('Name').fill(placementGroupName);
  await page.getByRole('radio', { name: 'Precision Time' }).waitFor();
  await page.getByRole('radio', { name: /^Partition/ }).check();
  await chooseOption(page, /Number of partitions/, '3');
  await screenshot(page, 'create-placement-group');
  await page.getByRole('button', { name: 'Create group' }).click();
  await expectFlash(page, `Successfully created placement group ${placementGroupName}`);
  await page.getByText(placementGroupName, { exact: true }).first().waitFor();
  await screenshot(page, 'placement-groups-list');
  await page.getByRole('radio', { name: `Select ${placementGroupName}` }).check();
  await clickAction(page, 'Delete placement group');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Successfully deleted placement group ${placementGroupName}`);
}

async function createNetworkInterface(page) {
  log('Create network interface');
  await openPage(
    page,
    `${BASE_URL}/ec2/network-interfaces/create`,
    heading(page, 'Create network interface'),
  );
  await page.getByPlaceholder('Description of your network interface').fill(interfaceDescription);
  await page
    .getByRole('button', { name: /Subnet/ })
    .first()
    .click();
  await page
    .getByRole('option', { name: new RegExp(SUBNET_ZONE) })
    .first()
    .click();
  await page.getByRole('checkbox', { name: 'default' }).check();
  await screenshot(page, 'create-network-interface');
  await page.getByRole('button', { name: 'Create network interface' }).last().click();
  await expectFlash(page, 'Successfully created network interface');
  created.networkInterfaceId = new URL(page.url()).pathname.split('/').pop() ?? '';
  await page.getByText(interfaceDescription).first().waitFor();

  log('Change the description');
  await clickAction(page, 'Change description');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Description').fill(`${interfaceDescription}-changed`);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Successfully changed description of ${created.networkInterfaceId}`);
  await page.getByText(`${interfaceDescription}-changed`).first().waitFor();
  await screenshot(page, 'network-interface-detail');
}

async function elasticIps(page) {
  log('Allocate an Elastic IP address');
  await openPage(
    page,
    `${BASE_URL}/ec2/elastic-ips/allocate`,
    heading(page, 'Allocate Elastic IP address'),
  );
  await page.getByRole('button', { name: 'Add new tag' }).click();
  await page.getByPlaceholder('Enter key').fill('Name');
  await page.getByPlaceholder('Enter value').fill(addressName);
  await screenshot(page, 'allocate-elastic-ip');
  await page.getByRole('button', { name: 'Allocate', exact: true }).click();
  await expectFlash(page, 'Elastic IP address allocated successfully.');
  await page.getByText(addressName, { exact: true }).first().waitFor();
  await screenshot(page, 'elastic-ips-list');

  log('Associate it with the network interface');
  await page.getByRole('button', { name: 'Associate this Elastic IP address' }).click();
  await heading(page, 'Associate Elastic IP address').waitFor();
  created.allocationId = new URL(page.url()).pathname.split('/').at(-2) ?? '';
  await page.getByRole('radio', { name: 'Network interface' }).check();
  await page
    .getByRole('button', { name: /Network interface/ })
    .last()
    .click();
  await page.getByRole('option', { name: new RegExp(created.networkInterfaceId) }).click();
  await screenshot(page, 'associate-elastic-ip');
  await page.getByRole('button', { name: 'Associate', exact: true }).click();
  await expectFlash(page, 'Elastic IP address associated successfully.');
  await page.getByRole('link', { name: created.networkInterfaceId }).waitFor();
  await screenshot(page, 'elastic-ip-detail');

  log('Disassociate it');
  await clickAction(page, 'Disassociate Elastic IP address');
  await page.getByRole('dialog').getByRole('button', { name: 'Disassociate' }).click();
  await expectFlash(page, 'Elastic IP address disassociated successfully.');

  log('Give it a reverse DNS record and offer it to another account');
  await clickAction(page, 'Update reverse DNS');
  const dns = page.getByRole('dialog', { name: 'Update reverse DNS' });
  await dns.getByRole('textbox', { name: 'Reverse DNS domain name' }).fill('mail.example.com');
  await dns.getByPlaceholder('update').fill('update');
  await screenshot(page, 'update-reverse-dns');
  await dns.getByRole('button', { name: 'Update' }).click();
  await expectFlash(page, 'Successfully updated the reverse DNS record');
  await page.getByText('mail.example.com.').first().waitFor();
  await clickAction(page, 'Enable transfers');
  const enable = page.getByRole('dialog', { name: 'Enable transfers' });
  await enable.getByRole('textbox', { name: 'Transfer account ID' }).fill('111122223333');
  await enable.getByPlaceholder('enable').fill('enable');
  await screenshot(page, 'enable-transfers');
  await enable.getByRole('button', { name: 'Submit' }).click();
  await expectFlash(page, 'Successfully enabled the transfer');
  await page.getByText('111122223333', { exact: true }).waitFor();
  await screenshot(page, 'elastic-ip-with-transfer');
  await clickAction(page, 'Disable transfers');
  const disable = page.getByRole('dialog', { name: 'Disable transfers' });
  await disable.getByPlaceholder('disable').fill('disable');
  await disable.getByRole('button', { name: 'Submit' }).click();
  await expectFlash(page, 'Successfully disabled the transfer');
  await clickAction(page, 'Release Elastic IP address');
  await page.getByRole('dialog').getByRole('button', { name: 'Release' }).click();
  await expectFlash(page, 'released successfully');
  await heading(page, /Elastic IP addresses/).waitFor();
  created.allocationId = '';
}

async function deleteNetworkInterface(page) {
  log('Delete the network interface from the list');
  await openPage(page, `${BASE_URL}/ec2/network-interfaces`, heading(page, /Network interfaces/));
  await selectRow(page, created.networkInterfaceId);
  await screenshot(page, 'network-interfaces-list');
  await clickAction(page, 'Delete');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Successfully deleted network interface ${created.networkInterfaceId}`);
  created.networkInterfaceId = '';
}

async function cleanUp() {
  if (created.allocationId) {
    const { address } = (await api('GET', `/ec2/elastic-ips/${created.allocationId}`)) ?? {};
    if (address?.associationId) {
      await api('POST', `/ec2/elastic-ips/${created.allocationId}/disassociate`, {
        associationId: address.associationId,
      }).catch(() => {});
    }
    await api('DELETE', `/ec2/elastic-ips/${created.allocationId}`).catch(() => {});
  }
  if (created.networkInterfaceId) {
    await api('DELETE', `/ec2/network-interfaces/${created.networkInterfaceId}`).catch(() => {});
  }
  if (created.groupId)
    await api('DELETE', `/ec2/security-groups/${created.groupId}`).catch(() => {});
  const { keyPairs = [] } = (await api('GET', '/ec2/key-pairs').catch(() => null)) ?? {};
  for (const keyPair of keyPairs.filter((item) => item.keyName.startsWith(prefix))) {
    await api('DELETE', `/ec2/key-pairs/${keyPair.keyPairId}`).catch(() => {});
  }
  await api('DELETE', `/ec2/placement-groups/${placementGroupName}`).catch(() => {});
}

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS, acceptDownloads: true });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);

  try {
    await warmUp(page);
    await createSecurityGroup(page);
    await editInboundRules(page);
    await deleteSecurityGroup(page);
    await keyPairs(page);
    await placementGroups(page);
    await createNetworkInterface(page);
    await elasticIps(page);
    await deleteNetworkInterface(page);
  } catch (error) {
    await screenshot(page, 'failure').catch(() => {});
    throw error;
  } finally {
    await browser.close();
  }
}

try {
  await run();
} catch (error) {
  problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  problems.push(...transientProblems);
} finally {
  await cleanUp();
}

if (problems.length > 0) {
  console.error(`[ec2-network-security smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
