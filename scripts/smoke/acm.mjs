// Browser smoke test for Certificate Manager: importing a certificate, its page, tags, a deletion
// that API Gateway blocks, reimporting, requesting a public certificate with its validation records,
// creating those records in Route 53 and deleting from the list. Needs the API, the web dev server and the emulator running.
// Usage: node scripts/smoke/acm.mjs [screenshot directory]
//
// A cut or malformed PEM stops the emulator, so the certificates here are real ones, and the unit
// tests check how broken ones are refused. The requested name is in none of the reserved domains,
// which the emulator turns down after a few seconds, so its request stays pending.
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';

import { createTestDomainCertificate } from '../../apps/api/src/services/apigateway/domain-names/test-domain-certificate.ts';
import { expectTitle } from './lib/expect-title.mjs';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const importedName = `f3-acm-smoke-${suffix}.example.net`;
const reimportedName = `f3-acm-smoke-again-${suffix}.example.net`;
const requestedName = `f3-acm-smoke-${suffix}.net`;
/** A reserved name: with its hosted zone there, the emulator issues the certificate. */
const issuedName = `f3-acm-smoke-${suffix}.test`;
const CERTIFICATE_PATH = /\/acm\/certificates\/([0-9a-f-]{36})$/;
const RELEASE_ATTEMPTS = 40;
const RELEASE_INTERVAL_MS = 500;
/** What the walk created. Clean-up finds the certificates by their names. */
const created = { importedId: null, requestedId: null, hasDomainName: false, zoneId: null };

async function deleteDomainName() {
  await api('DELETE', `/apigateway/domain-names/rest/${importedName}`);
  created.hasDomainName = false;
}

async function deleteZone() {
  const recordsPath = `/route53/hosted-zones/${created.zoneId}/records`;
  const { records } = await (await api('GET', recordsPath)).json();
  const others = records.filter(({ type }) => type === 'CNAME');
  if (others.length > 0) await api('POST', `${recordsPath}/delete`, { records: others });
  await api('DELETE', `/route53/hosted-zones/${created.zoneId}`);
  created.zoneId = null;
}

/** ACM lets go of a certificate a few seconds after the resource that used it is gone. */
async function waitUntilUnused(certificateId) {
  for (let attempt = 0; attempt < RELEASE_ATTEMPTS; attempt += 1) {
    const response = await api('GET', `/acm/certificates/${certificateId}`);
    if (response.status === 404) return;
    const { certificate } = await response.json();
    if (certificate.inUseBy.length === 0) return;
    await sleep(RELEASE_INTERVAL_MS);
  }
  throw new Error(`Certificate ${certificateId} is still in use`);
}

/** Also finds a certificate whose page never opened. Every one gets its try, whatever fails. */
async function deleteLeftCertificates() {
  const { certificates } = await (await api('GET', '/acm/certificates')).json();
  const left = certificates.filter(({ domainName }) => domainName.includes(suffix));
  const results = await Promise.allSettled(
    left.map(async ({ id }) => {
      await waitUntilUnused(id);
      await api('DELETE', `/acm/certificates/${id}`);
    }),
  );
  for (const { reason } of results.filter(({ status }) => status === 'rejected')) {
    console.warn(`Clean-up: ${reason.message}`);
  }
}

async function fillCertificate(page, domainName) {
  const { certificate, privateKey } = createTestDomainCertificate(domainName);
  await page.getByRole('textbox', { name: 'Certificate body' }).fill(certificate);
  await page.getByRole('textbox', { name: 'Certificate private key' }).fill(privateKey);
}

async function openedCertificateId(page) {
  await page.waitForURL(CERTIFICATE_PATH);
  return CERTIFICATE_PATH.exec(new URL(page.url()).pathname)[1];
}

await runSmoke({
  name: 'acm',
  warmUpPaths: [
    '/acm/certificates',
    '/acm/certificates/request',
    '/acm/certificates/import',
    '/acm/certificates/f3-acm-missing',
  ],
  walk: async ({ page, log, openPage, screenshot, expectText, confirmDeletion }) => {
    const dialog = page.getByRole('dialog');

    log('Import a certificate');
    await openPage('/acm/certificates');
    await expectTitle(page, 'Certificates | Certificate Manager');
    await page.getByRole('link', { name: 'Import', exact: true }).click();
    await page.getByRole('heading', { level: 1, name: 'Import certificate' }).waitFor();
    await page.getByRole('button', { name: 'Import certificate' }).click();
    await expectText(/^Enter one PEM-encoded X\.509 certificate/);
    await fillCertificate(page, importedName);
    await page.getByRole('button', { name: 'Add new tag' }).click();
    await page.getByPlaceholder('Enter key').fill('team');
    await page.getByPlaceholder('Enter value').fill('web');
    await screenshot('import');
    await page.getByRole('button', { name: 'Import certificate' }).click();
    created.importedId = await openedCertificateId(page);
    await expectText(`Successfully imported certificate with ID ${created.importedId}.`);
    await page.getByText('Imported at').waitFor();
    await page.getByRole('rowheader', { name: 'team' }).waitFor();
    await expectTitle(page, `Certificate details | ${created.importedId}`);
    await screenshot('imported-certificate');

    log('Manage tags');
    await page.getByRole('button', { name: 'Manage tags' }).click();
    await dialog.getByRole('button', { name: 'Add new tag' }).click();
    await dialog.getByPlaceholder('Enter key').nth(1).fill('stage');
    await screenshot('manage-tags');
    await dialog.getByRole('button', { name: 'Submit' }).click();
    await page.getByRole('rowheader', { name: 'stage' }).waitFor();

    log('A certificate in use cannot be deleted');
    created.hasDomainName = true;
    const imported = await (await api('GET', `/acm/certificates/${created.importedId}`)).json();
    await api('POST', '/apigateway/domain-names', {
      kind: 'rest',
      domainName: importedName,
      endpointType: 'REGIONAL',
      certificateArn: imported.certificate.arn,
      securityPolicy: 'TLS_1_2',
      tags: {},
    });
    await openPage(`/acm/certificates/${created.importedId}`);
    await page.getByRole('link', { name: new RegExp(`/domainnames/${importedName}$`) }).waitFor();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await dialog.getByText('Certificate in use').waitFor();
    await screenshot('certificate-in-use');
    await dialog.getByRole('link', { name: new RegExp(`/domainnames/${importedName}$`) }).click();
    await page.waitForURL(`**/apigateway/domain-names/rest/${importedName}`);
    await page.getByRole('link', { name: imported.certificate.arn }).click();
    await page.waitForURL(`**/acm/certificates/${created.importedId}`);
    // The page of the certificate would report that the domain name is gone
    await openPage('/acm/certificates');
    await deleteDomainName();
    await waitUntilUnused(created.importedId);

    log('Reimport it for another name');
    await openPage(`/acm/certificates/${created.importedId}`);
    await page.getByRole('link', { name: 'Reimport certificate' }).click();
    await page.waitForURL(`**/acm/certificates/${created.importedId}/import`);
    await fillCertificate(page, reimportedName);
    await screenshot('reimport');
    await page.getByRole('button', { name: 'Reimport certificate' }).click();
    await expectText(`Successfully reimported certificate with ID ${created.importedId}.`);
    await expectText(reimportedName);
    await page.getByRole('rowheader', { name: 'team' }).waitFor();

    log('Delete it from its page');
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await confirmDeletion();
    await expectText(`Certificate ${created.importedId} was deleted.`);
    await page.waitForURL('**/acm/certificates');

    log('Request a public certificate');
    await page.getByRole('link', { name: 'Request', exact: true }).click();
    const names = page.getByRole('textbox', { name: 'Fully qualified domain name' });
    await names.first().fill(requestedName);
    await page.getByRole('button', { name: 'Add another name to this certificate' }).click();
    await names.nth(1).fill(`*.${requestedName}`);
    await page.getByRole('radio', { name: 'ECDSA P 256' }).click();
    await screenshot('request');
    await page.getByRole('button', { name: 'Request', exact: true }).click();
    created.requestedId = await openedCertificateId(page);
    await expectText('This certificate waits for its CNAME records');
    await page.getByRole('rowheader', { name: `*.${requestedName}`, exact: true }).waitFor();
    await screenshot('pending-certificate');
    const downloadStarted = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export to CSV' }).click();
    const csv = await readFile(await (await downloadStarted).path(), 'utf8');
    if (!csv.includes(`${requestedName},_`)) throw new Error(`Unexpected CSV file: ${csv}`);

    log('Find it in the list and delete it there');
    await openPage('/acm/certificates');
    await page.getByPlaceholder('Search certificates').fill(requestedName);
    await page.keyboard.press('Enter');
    const row = page.getByRole('row').filter({ hasText: created.requestedId });
    await row.getByText('Pending validation').waitFor();
    await row.getByText('ECDSA P 256').waitFor();
    await row.getByRole('checkbox').click();
    await screenshot('list');
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await confirmDeletion();
    await expectText(`Certificate ${created.requestedId} was deleted.`);
    await row.waitFor({ state: 'detached' });

    log('Create the records of a certificate in Route 53');
    const zone = await api('POST', '/route53/hosted-zones', { name: issuedName, isPrivate: false });
    created.zoneId = (await zone.json()).hostedZone.id;
    const request = await api('POST', '/acm/certificates', {
      domainNames: [issuedName, `www.${issuedName}`],
      keyAlgorithm: 'RSA_2048',
      allowsExport: false,
    });
    const issuedId = (await request.json()).certificate.id;
    await openPage(`/acm/certificates/${issuedId}`);
    await page.getByRole('link', { name: 'Create records in Route 53' }).click();
    await page.waitForURL(`**/acm/certificates/${issuedId}/create-dns-records`);
    await expectTitle(page, `Create DNS records | ${issuedId}`);
    await page.getByRole('checkbox', { name: `Select www.${issuedName}` }).waitFor();
    await screenshot('create-dns-records');
    await page.getByRole('button', { name: 'Create records' }).click();
    await expectText(
      `Successfully created DNS records in Amazon Route 53 for certificate with ID ${issuedId}.`,
    );
    await page.getByRole('button', { name: 'Issued' }).waitFor();
    await screenshot('issued-certificate');

    log('The help of an Info link');
    await openPage('/acm/certificates/import');
    await page.getByRole('button', { name: 'Info: Certificate details' }).click();
    await expectText(/A self-signed certificate works too/);
  },
  cleanUp: async () => {
    if (created.hasDomainName) await deleteDomainName();
    if (created.zoneId) await deleteZone();
    await deleteLeftCertificates();
  },
});
