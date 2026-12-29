// Browser smoke test for general purpose buckets and their objects: create a bucket with its
// settings, upload with settings, the object page and actions, and every tab of the bucket page.
// Needs the API, the web dev server and the emulator. It names its resources lc-s3b-smoke-* and
// deletes them at the end.
// Usage: node scripts/smoke/s3-buckets.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { Buffer } from 'node:buffer';
import {
  putTextObject,
  removeBucket,
  removeRole,
  runSmoke,
  s3Api,
  uniqueSuffix,
} from './lib/s3-smoke.mjs';

const REPLICATION_TIMEOUT_MS = 20_000;
const POLL_INTERVAL_MS = 1000;

const suffix = uniqueSuffix();
const source = `lc-s3b-smoke-src-${suffix}`;
const target = `lc-s3b-smoke-dst-${suffix}`;
const roleName = `lc-s3b-smoke-role-${suffix}`;
const bucketPath = `/s3/buckets/${source}`;
const READ_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Sid: 'SmokeRead',
      Effect: 'Allow',
      Principal: { AWS: 'arn:aws:iam::000000000000:root' },
      Action: 's3:GetObject',
      Resource: `arn:aws:s3:::${source}/*`,
    },
  ],
});

function exactText(page, text) {
  return page.getByText(text, { exact: true }).locator('visible=true').first();
}

async function checkCreateBucket(smoke) {
  const { page } = smoke;
  await smoke.open('/s3/buckets/create', smoke.heading('Create bucket'));
  await smoke.field('Bucket name').fill(source);
  await page.getByRole('radio', { name: 'ACLs enabled' }).check();
  await page.getByRole('checkbox', { name: 'Block all public access' }).uncheck();
  await page.getByRole('checkbox', { name: /^I acknowledge/ }).check();
  await page
    .getByRole('radiogroup', { name: 'Bucket Versioning' })
    .getByRole('radio', { name: 'Enable' })
    .check();
  await smoke.button('Add new tag').click();
  await smoke.field('Tag key 1').fill('team');
  await smoke.field('Tag value 1').fill('storage');
  await smoke.screenshot('create-bucket');
  await smoke.button('Create bucket').click();
  await smoke.expectText(`Successfully created bucket "${source}"`);

  await smoke.open('/s3/buckets/create', smoke.heading('Create bucket'));
  await smoke.field('Bucket name').fill(target);
  await smoke.button('Choose bucket').click();
  await page.getByRole('dialog').getByRole('radio', { name: source }).check();
  await page.getByRole('dialog').getByRole('button', { name: 'Choose', exact: true }).click();
  await smoke.expectText(`s3://${source}`);
  await page.getByRole('checkbox', { name: /^I acknowledge/ }).check();
  await smoke.screenshot('create-bucket-copied-settings');
  await smoke.button('Create bucket').click();
  await smoke.expectText(`Successfully created bucket "${target}"`);
  const copy = await s3Api('GET', `/buckets/${target}/properties`);
  if (copy.versioning.value.status !== 'Enabled' || copy.tags.value.team !== 'storage') {
    throw new Error(`The settings were not copied: ${JSON.stringify(copy)}`);
  }
}

async function checkUpload(smoke) {
  const { page } = smoke;
  await smoke.open(`/s3/buckets/${source}/upload`, smoke.heading('Upload'));
  await page.getByTestId('upload-file-input').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('hello'),
  });
  await smoke.button('Permissions').click();
  await page.getByRole('radio', { name: 'Grant public-read access' }).check();
  await page.getByRole('checkbox', { name: /^I understand the risk/ }).check();
  await smoke.button('Properties').click();
  await page.getByRole('radio', { name: /Standard-IA/ }).check();
  await smoke.button('Add tag').click();
  await smoke.field('Key').fill('stage');
  await smoke.field(/^Value/).fill('dev');
  await smoke.screenshot('upload-settings');
  await smoke.button('Upload').click();
  await smoke.expectText('Upload succeeded');
  await page.getByRole('tab', { name: 'Configuration' }).click();
  await smoke.screenshot('upload-configuration');
}

async function checkObjects(smoke) {
  const { page } = smoke;
  await putTextObject(source, 'notes.txt', 'hello again');
  await smoke.open(bucketPath, page.getByRole('link', { name: 'notes.txt' }));
  // The toggle follows the URL, which the router updates a moment after the click
  const showVersions = page.getByRole('checkbox', { name: 'Show versions' });
  await showVersions.click();
  await page.getByRole('columnheader', { name: 'Version ID' }).first().waitFor();
  if (!(await showVersions.isChecked())) throw new Error('Show versions stayed off');
  if (!page.url().includes('showversions=true')) throw new Error('Show versions is not in the URL');
  await smoke.screenshot('objects-with-versions');

  const objectPath = `/s3/buckets/${source}/object?prefix=notes.txt`;
  await smoke.open(objectPath, smoke.heading('notes.txt'));
  await smoke.screenshot('object-properties');
  for (const tabName of ['Permissions', 'Versions']) {
    await page.getByRole('tab', { name: tabName }).click();
    await smoke.screenshot(`object-${tabName.toLowerCase()}`);
  }

  await smoke.chooseAction('Object actions', 'Edit storage class');
  await smoke.heading('Edit storage class').waitFor();
  await page.getByRole('radio', { name: /Glacier Instant Retrieval/ }).check();
  await smoke.screenshot('edit-storage-class');
  await smoke.button('Save changes').click();
  await smoke.expectText('Successfully edited storage class');
  await smoke.screenshot('edit-storage-class-status');
}

/** The list keeps Download off for an archived object, and turns it on when a restore is done. */
async function checkRestore(smoke) {
  const { page } = smoke;
  await putTextObject(source, 'ice.txt', 'ice');
  await s3Api('POST', `/buckets/${source}/object-actions/storage-class`, {
    targets: { objects: [{ key: 'ice.txt' }] },
    storageClass: 'GLACIER',
  });
  const select = page.getByRole('checkbox', { name: 'Select ice.txt' });
  await smoke.open(bucketPath, select);
  await select.click();
  if (await page.getByRole('link', { name: 'Download' }).count()) {
    throw new Error('Download is on for an archived object');
  }
  await smoke.chooseAction('Actions', 'Initiate restore');
  await smoke.heading('Initiate restore').waitFor();
  await page.getByRole('spinbutton').fill('1');
  await smoke.button('Initiate restore').click();
  await smoke.expectText('Successfully initiated restore');
  await smoke.open(bucketPath, select);
  await select.click();
  await page.getByRole('link', { name: 'Download' }).waitFor();
  await smoke.screenshot('objects-restored');
}

async function checkPropertiesAndPermissions(smoke) {
  const { page } = smoke;
  await smoke.open(`${bucketPath}?tab=properties`, smoke.heading('Event notifications'));
  await smoke.screenshot('bucket-properties');
  await smoke.button('Edit Transfer acceleration').click();
  await page.getByRole('radio', { name: 'Enable' }).check();
  await smoke.button('Save changes').click();
  await smoke.expectText('Successfully edited Transfer acceleration.');

  await smoke.open(`${bucketPath}?tab=permissions`, smoke.heading('Permissions overview'));
  await smoke.button('Edit Bucket policy').click();
  await smoke.heading('Edit bucket policy').waitFor();
  await smoke.typeIntoCodeEditor(READ_POLICY);
  await smoke.screenshot('edit-bucket-policy');
  await smoke.button('Save changes').click();
  await smoke.expectText('Successfully edited bucket policy.');
  await smoke.expectText('SmokeRead');
  await smoke.screenshot('bucket-permissions');
}

async function waitForReplica(key) {
  const deadline = Date.now() + REPLICATION_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const { objects } = await s3Api('GET', `/buckets/${target}/objects?prefix=`);
    if (objects.some((object) => object.key === key)) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`${key} was not replicated`);
}

async function checkManagement(smoke) {
  const { page } = smoke;
  await smoke.open(`${bucketPath}?tab=management`, smoke.heading('Lifecycle rules'));
  await smoke.button('Create lifecycle rule').click();
  await smoke.field('Lifecycle rule name').fill('old logs');
  await smoke.field('Prefix').fill('logs/');
  await page
    .getByRole('checkbox', {
      name: 'Transition current versions of objects between storage classes',
    })
    .check();
  await page.getByRole('checkbox', { name: 'Expire current versions of objects' }).check();
  const days = page.getByRole('textbox', { name: 'Days after object creation' });
  await days.nth(0).fill('30');
  await days.nth(1).fill('365');
  await smoke.screenshot('create-lifecycle-rule');
  await smoke.button('Create rule').click();
  await smoke.expectText('Successfully created lifecycle rule "old logs".');

  await smoke.button('Create replication rule').click();
  await smoke.field('Replication rule name').fill('copy all');
  await page.getByRole('radio', { name: 'Apply to all objects in the bucket' }).check();
  await smoke.field('Destination bucket').fill(`s3://${target}`);
  await smoke.field(/role name/i).fill(roleName);
  await smoke.screenshot('create-replication-rule');
  await smoke.button('Save').click();
  await smoke.expectText('Successfully created replication rule "copy all".');
  await putTextObject(source, 'replicated.txt', 'copy me');
  await waitForReplica('replicated.txt');

  await smoke.button('Create inventory configuration').click();
  await smoke.field('Inventory configuration name').fill('daily');
  await smoke.field('Destination').fill(`s3://${target}/inventory`);
  await smoke.screenshot('create-inventory-configuration');
  await smoke.button('Create').click();
  await smoke.expectText('Successfully created inventory configuration "daily".');
  await smoke.screenshot('bucket-management');
}

async function checkMetricsAndMetadata(smoke) {
  await smoke.open(`${bucketPath}?tab=metrics`, smoke.heading('Request metrics'));
  await smoke.button('Create filter').click();
  await smoke.field('Filter name').fill('EntireBucket');
  await smoke.screenshot('create-metrics-filter');
  // The page heading and the submit button share the name
  await smoke.button('Create filter').click();
  await smoke.expectText('Successfully created filter "EntireBucket".');
  await putTextObject(source, 'measured.txt', 'count me');
  await exactText(smoke.page, 'All requests (Count, sum)').waitFor();
  await smoke.screenshot('bucket-metrics');

  await smoke.open(`${bucketPath}?tab=metadata`, smoke.heading('Metadata configuration'));
  await smoke.screenshot('bucket-metadata');
  await smoke.button('Create metadata configuration').click();
  await smoke.heading('Live inventory table').waitFor();
  await smoke.screenshot('create-metadata-configuration');
}

async function checkCreateFolder(smoke) {
  const { page } = smoke;
  await smoke.open(`/s3/buckets/${source}/object/create_folder`, smoke.heading('Create folder'));
  await smoke.field('Folder name').fill('reports');
  await page.getByRole('radio', { name: 'Specify an encryption key', exact: true }).check();
  await smoke.screenshot('create-folder');
  await smoke.button('Create folder').click();
  await smoke.expectText('Successfully created folder "reports".');
}

async function cleanUp() {
  for (const bucket of [source, target]) await removeBucket(bucket);
  await removeRole(roleName);
}

await runSmoke({
  name: 'buckets',
  steps: {
    'creating buckets': checkCreateBucket,
    'uploading with settings': checkUpload,
    'creating a folder': checkCreateFolder,
    'objects, versions and object actions': checkObjects,
    'restoring an archived object': checkRestore,
    'bucket properties and permissions': checkPropertiesAndPermissions,
    'lifecycle, replication and inventory': checkManagement,
    'metrics and metadata': checkMetricsAndMetadata,
  },
  cleanUp,
  warmUpPaths: [
    '/s3/buckets',
    '/s3/buckets/create',
    `${bucketPath}/upload`,
    `${bucketPath}?tab=management`,
    `${bucketPath}?tab=metrics`,
  ],
});
