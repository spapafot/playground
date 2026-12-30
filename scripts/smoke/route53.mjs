// Browser smoke test for Route 53: a public and a private hosted zone, two weighted records with
// one name, the edit of one of them, a zone file, an alias, Test record, a protected record, a
// key-signing key with DNSSEC signing, the advanced features, a health check, a health check
// source, and a CIDR collection that an IP-based record uses. Needs the API, the web dev server and
// the emulator.
// Usage: node scripts/smoke/route53.mjs [screenshot directory]
//
// No name is looked up in the DNS: the emulator answers only through Test record.
import { setTimeout as sleep } from 'node:timers/promises';

import { expectTitle } from './lib/expect-title.mjs';
import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const zoneName = `r53-smoke-${suffix}.test`;
const checkName = `pg-r53-smoke-${suffix}`;
const collectionName = `pg-r53-smoke-${suffix}`;
const keyAlias = `pg-r53-smoke-${suffix}`;
const kskName = 'smoke_ksk';
const STATUS_TIMEOUT_MS = 120_000;
const KEY_DELETION_DAYS = 7;
const SOURCE_POLL_MS = 1000;
const ZONE_FILE = `$TTL 1h
api   IN A   192.0.2.5
      IN A   192.0.2.6
@     IN MX  10 mail
note  IN TXT "one two" "three"`;
const ZONE_PATH = /\/route53\/hosted-zones\/(Z[0-9A-Z]+)$/;
const CHECK_PATH = /\/route53\/health-checks\/([0-9a-f-]{36})$/;
const COLLECTION_PATH = /\/route53\/cidr-collections\/([0-9a-f-]{36})$/;

async function readApi(apiPath) {
  return (await api('GET', apiPath)).json();
}

async function listRecords(zoneId) {
  return (await readApi(`/route53/hosted-zones/${zoneId}/records`)).records;
}

function isOfZoneItself({ name, type }) {
  return name === zoneName && ['NS', 'SOA'].includes(type);
}

/** Finds what the run made by its name, so that it also finds what a failed step left. */
async function deleteZones() {
  const { hostedZones } = await readApi('/route53/hosted-zones');
  for (const { id } of hostedZones.filter(({ name }) => name === zoneName)) {
    const zonePath = `/route53/hosted-zones/${id}`;
    const { protections } = await readApi(`${zonePath}/record-protections`);
    if (protections.length > 0) {
      await api('POST', `${zonePath}/record-protections/delete`, { protections });
    }
    const records = (await listRecords(id)).filter((record) => !isOfZoneItself(record));
    if (records.length > 0) await api('POST', `${zonePath}/records/delete`, { records });
    await api('DELETE', zonePath);
  }
}

async function deleteHealthChecks() {
  const { healthChecks } = await readApi('/route53/health-checks');
  for (const { id } of healthChecks.filter(({ name }) => name?.startsWith(checkName))) {
    await api('DELETE', `/route53/health-checks/${id}`);
  }
}

/** The emulator refuses to delete a source while it is being created, so this waits for it. */
async function deleteSources() {
  const deadline = Date.now() + STATUS_TIMEOUT_MS;
  for (;;) {
    const { healthCheckSources } = await readApi('/route53/health-check-sources');
    const source = healthCheckSources.find(({ name }) => name === checkName);
    if (!source) return;
    const isBusy = /_(PENDING|IN_PROGRESS)$/.test(source.status);
    if (!isBusy) await api('DELETE', `/route53/health-check-sources/${source.id}`);
    if (Date.now() > deadline) throw new Error(`Health check source ${source.id} is still there`);
    await sleep(SOURCE_POLL_MS);
  }
}

async function deleteKmsKeys() {
  const { keys } = await readApi('/kms/keys?manager=customer');
  for (const { keyId } of keys.filter(({ aliases }) => aliases.includes(keyAlias))) {
    await api('DELETE', `/kms/aliases/${keyAlias}`);
    await api('POST', `/kms/keys/${keyId}/deletion`, { pendingWindowInDays: KEY_DELETION_DAYS });
  }
}

async function deleteCollections() {
  const { cidrCollections } = await readApi('/route53/cidr-collections');
  for (const { id } of cidrCollections.filter(({ name }) => name === collectionName)) {
    await api('DELETE', `/route53/cidr-collections/${id}`);
  }
}

async function cleanUp() {
  for (const step of [
    deleteZones,
    deleteKmsKeys,
    deleteHealthChecks,
    deleteSources,
    deleteCollections,
  ]) {
    await step().catch((error) => console.warn(`Clean-up: ${error.message}`));
  }
}

/**
 * Tries to delete a record that is protected. In a page of its own, because the run counts every
 * request that is refused as a problem.
 */
async function expectRefusedDeletion(page, recordLabel) {
  const otherPage = await page.context().browser().newPage(PAGE_OPTIONS);
  try {
    await otherPage.goto(page.url());
    await otherPage.getByRole('checkbox', { name: recordLabel }).click();
    await otherPage.getByRole('button', { name: 'Delete record', exact: true }).click();
    const dialog = otherPage.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await dialog.getByText('Failed to delete record').waitFor();
    await dialog.getByText(/protect/i).waitFor();
  } finally {
    await otherPage.close();
  }
}

async function openedId(page, pattern) {
  await page.waitForURL(pattern);
  return pattern.exec(new URL(page.url()).pathname)[1];
}

function assertEqual(actual, expected, what) {
  const [actualText, expectedText] = [actual, expected].map((value) => JSON.stringify(value));
  if (actualText !== expectedText) {
    throw new Error(`${what}: expected ${expectedText}, got ${actualText}`);
  }
}

await runSmoke({
  name: 'route53',
  warmUpPaths: [
    '/route53/dashboard',
    '/route53/hosted-zones',
    '/route53/hosted-zones/create',
    '/route53/health-checks',
    '/route53/health-checks/create',
    '/route53/health-checks?tab=sources',
    '/route53/cidr-collections',
    '/route53/cidr-collections/create',
  ],
  cleanUp,
  walk: async ({ page, log, openPage, screenshot, expectText, chooseOption, confirmDeletion }) => {
    const dialog = page.getByRole('dialog');
    // Exact, because the Info link beside a title has the title in its name
    const button = (name) => page.getByRole('button', { name, exact: true });
    const textbox = (name) => page.getByRole('textbox', { name });
    const chooseAction = async (name) => {
      await button('Actions').click();
      await page.getByRole('menuitem', { name }).click();
    };

    log('Create a CIDR collection');
    await openPage('/route53/cidr-collections/create');
    await textbox(/^Collection name/).fill(collectionName);
    await textbox(/^CIDR location name/).fill('office');
    await textbox(/^CIDR blocks/).fill('192.0.2.0/24');
    await button('Create CIDR collection').click();
    await openedId(page, COLLECTION_PATH);
    await expectText(`CIDR collection ${collectionName} was created.`);
    await page.getByRole('radio', { name: /office/ }).click();
    await button('Edit').click();
    await dialog.getByRole('textbox', { name: /^CIDR blocks/ }).fill('192.0.2.0/24\n2001:db8::/32');
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expectText('CIDR location office was updated.');
    await expectText('2001:db8::/32');
    await screenshot('cidr-collection');

    log('Create a health check source');
    await openPage('/route53/health-checks?tab=sources');
    await button('Create health check source').first().click();
    await dialog.getByRole('textbox', { name: /^Name/ }).fill(checkName);
    await dialog.getByRole('button', { name: /^VPC/ }).click();
    await page.getByRole('option', { name: /\(default\)/ }).click();
    await dialog.getByRole('button', { name: /^Subnets/ }).click();
    for (const index of [0, 1]) await page.getByRole('option').nth(index).click();
    await page.keyboard.press('Escape');
    await dialog.getByRole('button', { name: /^Security groups/ }).click();
    await page.getByRole('option').first().click();
    await page.keyboard.press('Escape');
    await screenshot('create-source');
    await dialog.getByRole('button', { name: 'Create health check source' }).click();
    await expectText(/^The health check source is being created/);
    await dialog.waitFor({ state: 'hidden' });
    await page.getByRole('row', { name: new RegExp(checkName) }).waitFor();

    log('Create a health check and wait for its status');
    await openPage('/route53/health-checks/create');
    await textbox(/^Name/).fill(checkName);
    await page.getByRole('radio', { name: /^Public endpoint/ }).click();
    await page.getByRole('radio', { name: 'Domain name' }).click();
    await textbox(/^Domain name/).fill('www.example.com/status');
    await page.getByRole('radio', { name: /^Fast/ }).click();
    await page.getByRole('spinbutton', { name: /^Failure threshold/ }).fill('1');
    await screenshot('create-health-check');
    await button('Create health check').click();
    const checkId = await openedId(page, CHECK_PATH);
    await expectText('http://www.example.com:80/status');
    // The emulator reaches only what it serves itself
    await page.getByText('Unhealthy', { exact: true }).waitFor({ timeout: STATUS_TIMEOUT_MS });
    await page.getByRole('tab', { name: 'Health checkers' }).click();
    await expectText(/^Failure: /);
    await screenshot('health-checkers');

    log('Invert the health check and edit it');
    await button('Invert').click();
    await dialog.getByRole('button', { name: 'Invert' }).click();
    await expectText(`The status of health check ${checkName} is inverted.`);
    await button('Edit').click();
    await page.getByRole('spinbutton', { name: /^Failure threshold/ }).fill('2');
    await button('Save changes').click();
    await expectText(`Health check ${checkName} was updated.`);
    const { healthCheck } = await readApi(`/route53/health-checks/${checkId}`);
    assertEqual(
      [healthCheck.failureThreshold, healthCheck.isInverted, healthCheck.path],
      [2, true, '/status'],
      'Edited health check',
    );

    log('Create a hosted zone');
    await openPage('/route53/hosted-zones');
    await expectTitle(page, 'Hosted zones | Route 53');
    await button('Create hosted zone').first().click();
    await textbox(/^Domain name/).fill(zoneName);
    await button('Create hosted zone').click();
    const zoneId = await openedId(page, ZONE_PATH);
    await page.getByRole('heading', { level: 1, name: new RegExp(zoneName) }).waitFor();
    await screenshot('hosted-zone');

    log('Create two weighted records with one name');
    await openPage(`/route53/hosted-zones/${zoneId}/create-record`);
    await button('Add another record').click();
    for (const [index, recordId, weight, value] of [
      [0, 'heavy', '75', '203.0.113.10'],
      [1, 'light', '25', '203.0.113.20'],
    ]) {
      await textbox(/^Record name/)
        .nth(index)
        .fill('shares');
      await textbox(/^Value/)
        .nth(index)
        .fill(value);
      await button(/^Routing policy/)
        .nth(index)
        .click();
      await page.getByRole('option', { name: /^Weighted/ }).click();
      await page
        .getByRole('spinbutton', { name: /^Weight/ })
        .nth(index)
        .fill(weight);
      await textbox(/^Record ID/)
        .nth(index)
        .fill(recordId);
    }
    await screenshot('create-records');
    await button('Create records').click();
    await page.waitForURL(ZONE_PATH);
    await page.getByRole('row', { name: /shares\..*203\.0\.113\.10/ }).waitFor();
    await page.getByRole('row', { name: /shares\..*203\.0\.113\.20/ }).waitFor();

    log('Edit one of them, and only that one changes');
    const before = await listRecords(zoneId);
    await page.getByRole('checkbox', { name: /shares.*heavy/ }).click();
    await button('Edit record').click();
    await page.getByRole('spinbutton', { name: /^Weight/ }).fill('70');
    await screenshot('edit-record');
    await button('Save').click();
    await page.getByRole('row', { name: /shares\..*Weighted.*70/ }).waitFor();
    assertEqual(
      await listRecords(zoneId),
      before.map((record) =>
        record.setIdentifier === 'heavy'
          ? { ...record, routing: { policy: 'weighted', weight: 70 } }
          : record,
      ),
      'Records after the edit',
    );

    log('Create an IP-based record');
    await openPage(`/route53/hosted-zones/${zoneId}/create-record`);
    await textbox(/^Record name/).fill('where');
    await textbox(/^Value/).fill('198.51.100.1');
    await chooseOption(/^Routing policy/, /^IP-based/);
    await chooseOption(/^IP-based/, /^office/);
    await textbox(/^Record ID/).fill('office');
    await button('Create records').click();
    await page.waitForURL(ZONE_PATH);

    log('Create a record with the wizard');
    await openPage(`/route53/hosted-zones/${zoneId}/create-record`);
    await button('Switch to wizard').click();
    await page.getByRole('radio', { name: /^Multivalue answer/ }).click();
    await button('Next').click();
    await button('Define multivalue answer record').first().click();
    await dialog.getByRole('textbox', { name: /^Record name/ }).fill('many');
    await dialog.getByRole('textbox', { name: /^Value/ }).fill('203.0.113.30');
    await dialog.getByRole('textbox', { name: /^Record ID/ }).fill('one');
    await screenshot('record-wizard');
    await dialog.getByRole('button', { name: 'Define multivalue answer record' }).click();
    await button('Create records').click();
    await page.waitForURL(ZONE_PATH);
    await page.getByRole('row', { name: /many\..*Multivalue/ }).waitFor();

    log('Import a zone file');
    await openPage(`/route53/hosted-zones/${zoneId}/import`);
    await page.getByRole('textbox', { name: /^Zone file/ }).fill(ZONE_FILE);
    await expectText(`10 mail.${zoneName}.`);
    await screenshot('import-zone-file');
    await button('Import').click();
    await page.waitForURL(ZONE_PATH);
    const note = (await listRecords(zoneId)).find(({ type }) => type === 'TXT');
    assertEqual([note?.values, note?.ttl], [['"one two" "three"'], 3600], 'Imported TXT record');

    log('Create an alias of an imported record');
    await openPage(`/route53/hosted-zones/${zoneId}/create-record`);
    await textbox(/^Record name/).fill('pointer');
    await page.getByRole('checkbox', { name: 'Alias' }).click();
    await chooseOption(/^Route traffic to/, /^Alias to another record/);
    await chooseOption(/Choose record/, `api.${zoneName}`);
    await button('Create records').click();
    await page.waitForURL(ZONE_PATH);

    log('Protect the record behind the alias, and see that it stays');
    const protectedRecord = `Select A record api.${zoneName}`;
    await page.getByRole('checkbox', { name: protectedRecord }).click();
    await button('Add record protection').click();
    await dialog.getByRole('button', { name: 'Add record protection' }).click();
    await expectText('The record protection was added.');
    await expectRefusedDeletion(page, protectedRecord);
    const kept = (await listRecords(zoneId)).filter(({ name }) => name === `api.${zoneName}`);
    assertEqual(kept.length, 1, 'Protected records after the refused deletion');
    await button('Remove record protection').click();
    await dialog.getByRole('button', { name: 'Remove', exact: true }).click();
    await expectText('The record protection was removed.');

    log('Test the alias');
    await openPage(`/route53/hosted-zones/${zoneId}/test-record`);
    await page.getByRole('combobox', { name: /^Record name/ }).fill('pointer');
    await button('Get response').click();
    await expectText('No Error');
    await expectText('192.0.2.6');
    await screenshot('test-record');

    log('Create a KSK, sign the hosted zone with it, and take both back');
    await openPage(`/route53/hosted-zones/${zoneId}?tab=dnssec`);
    await button('Switch to advanced view').click();
    await button('Create KSK').click();
    await dialog.getByRole('textbox', { name: /^KSK name/ }).fill(kskName);
    await dialog.getByRole('textbox', { name: /^Alias/ }).fill(keyAlias);
    await dialog.getByRole('button', { name: 'Create KSK' }).click();
    await expectText(`KSK ${kskName} was created.`);
    await dialog.waitFor({ state: 'hidden' });
    await page.getByRole('radio', { name: `Select ${kskName}` }).click();
    await button('Enable DNSSEC signing').click();
    await dialog.getByRole('button', { name: 'Enable signing' }).click();
    await expectText(`DNSSEC signing is on for ${zoneName}.`);
    await screenshot('dnssec-signing');
    await button('Disable DNSSEC signing').click();
    await dialog.getByRole('checkbox', { name: /^The parent zone has no DS record/ }).check();
    await dialog.getByRole('button', { name: 'Disable', exact: true }).click();
    await expectText(`DNSSEC signing is off for ${zoneName}.`);
    await chooseAction('Deactivate KSK');
    await dialog.getByRole('button', { name: 'Deactivate', exact: true }).click();
    await expectText(`KSK ${kskName} was deactivated.`);
    await chooseAction('Delete KSK');
    await confirmDeletion();
    await expectText(`Key-signing key ${kskName} was deleted.`);

    log('Upgrade the hosted zone and look at its advanced features');
    await openPage(`/route53/hosted-zones/${zoneId}`);
    await button('Upgrade to advanced').first().click();
    await dialog.getByRole('button', { name: /Upgrade/ }).click();
    await page.getByText('Advanced', { exact: true }).first().waitFor();
    for (const [tab, text] of [
      ['Accelerated recovery', 'Disabled'],
      ['DNSSEC signing', 'You have not enabled DNSSEC signing for this hosted zone'],
      ['Change guardrails', 'Alias target check'],
      ['Change history', /^Changes since/],
      ['Record protections', 'No record protections'],
    ]) {
      await page.getByRole('tab', { name: tab }).click();
      await expectText(text);
    }
    await screenshot('record-protections');

    log('Create a private hosted zone with the same name');
    await openPage('/route53/hosted-zones/create');
    await textbox(/^Domain name/).fill(zoneName);
    await page.getByRole('radio', { name: /^Private hosted zone/ }).click();
    await page.getByRole('radio', { name: /^Advanced/ }).click();
    await page.getByRole('checkbox', { name: /^Enable public DNS fallback/ }).check();
    await page.getByRole('button', { name: /^VPC ID/ }).click();
    await page.getByRole('option').first().click();
    await button('Create hosted zone').click();
    const privateZoneId = await openedId(page, ZONE_PATH);
    const { hostedZone } = await readApi(`/route53/hosted-zones/${privateZoneId}`);
    assertEqual(
      [hostedZone.isPrivate, hostedZone.isPublicDnsFallbackEnabled, hostedZone.vpcs.length],
      [true, true, 1],
      'Private hosted zone',
    );
    await page.getByRole('button', { name: /^Test record/, disabled: true }).waitFor();
    await screenshot('private-hosted-zone');

    log('See the numbers on the dashboard');
    await openPage('/route53/dashboard');
    await page.getByRole('link', { name: /^Hosted zones: [1-9]/ }).waitFor();
    await page.getByRole('link', { name: /^Health checks: [1-9]/ }).waitFor();
    await screenshot('dashboard');

    log('Delete the records and the hosted zone');
    await openPage(`/route53/hosted-zones/${zoneId}`);
    await page.getByRole('tab', { name: /^Records/ }).click();
    for (const { name, type, setIdentifier } of (await listRecords(zoneId)).filter(
      (record) => !isOfZoneItself(record),
    )) {
      const label = [type, name.replaceAll('.', '\\.'), setIdentifier].filter(Boolean).join('.*');
      await page.getByRole('checkbox', { name: new RegExp(label) }).click();
    }
    await button(/^Delete records?$/).click();
    await screenshot('delete-records');
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('tab', { name: 'Records (2)' }).waitFor();
    await button('Delete zone').click();
    await dialog.getByPlaceholder('delete').fill('delete');
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.waitForURL('**/route53/hosted-zones');

    log('Delete the health check from the list');
    await openPage('/route53/health-checks');
    await button(`Actions for ${checkName}`).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await dialog.getByPlaceholder('confirm').fill('confirm');
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await expectText(`Health check ${checkName} was deleted.`);

    log('Delete the health check source once it is there');
    await openPage('/route53/health-checks?tab=sources');
    const sourceRow = page.getByRole('row', { name: new RegExp(`${checkName}.*Available`) });
    await sourceRow.waitFor({ timeout: STATUS_TIMEOUT_MS });
    await sourceRow.getByRole('radio').click();
    await button('Delete').click();
    await confirmDeletion();
    await expectText(`Health check source ${checkName} was deleted.`);
  },
});
