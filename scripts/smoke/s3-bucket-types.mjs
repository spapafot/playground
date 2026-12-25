// Browser smoke test for the S3 bucket types beside general purpose buckets. Needs the API, the
// web dev server and the emulator. It names its resources lc-s3a-smoke-* and deletes them at the
// end.
// Usage: node scripts/smoke/s3-bucket-types.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { Buffer } from 'node:buffer';
import { putTextObject, runSmoke, s3Api, uniqueSuffix } from './lib/s3-smoke.mjs';

const suffix = uniqueSuffix();
const directoryBase = `lc-s3a-smoke-${suffix}`;
const directoryBucket = `${directoryBase}--use1-az4--x-s3`;
const directoryAccessPoint = `lc-s3a-smoke-ap-${suffix}--use1-az4--xa-s3`;
const tableBucket = `lc-s3a-smoke-tables-${suffix}`;
const replicaBucket = `lc-s3a-smoke-replica-${suffix}`;
const REPLICATION_ROLE = 'arn:aws:iam::000000000000:role/lc-s3a-smoke-replication';
const vectorBucket = `lc-s3a-smoke-vectors-${suffix}`;
const logBucket = `lc-s3a-smoke-logs-${suffix}`;
const ACTIVE_POLLS = 30;
const POLL_MS = 1000;

async function checkDirectoryBuckets(smoke) {
  const { page } = smoke;
  await smoke.open('/s3/buckets/create', page.getByRole('radio', { name: /Directory/ }));
  // The tile opens the other form, so there is no checked state to wait for
  await page.getByRole('radio', { name: /Directory/ }).click();
  await smoke.field('Bucket base name').fill(directoryBase);
  await smoke.choose(/Availability Zone/, 'use1-az4');
  await page.getByRole('checkbox', { name: /I acknowledge/ }).check();
  await smoke.screenshot('create-directory-bucket');
  await smoke.button('Create bucket').click();
  await smoke.expectText(`Successfully created bucket "${directoryBucket}"`);
  await smoke.screenshot('directory-buckets');

  await putTextObject(directoryBucket, 'logs/1.txt', 'one');
  await page.getByRole('link', { name: directoryBucket, exact: true }).click();
  await smoke.button('Upload').click();
  await page.getByTestId('upload-file-input').setInputFiles({
    name: 'hello.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('hello'),
  });
  await smoke.button('Properties').click();
  await smoke.heading('Checksums').waitFor();
  if (await smoke.heading('Server-side encryption').count()) {
    throw new Error('A directory bucket upload offers an encryption choice');
  }
  await smoke.screenshot('directory-bucket-upload');
  await smoke.button('Upload').click();
  await smoke.expectText('Upload succeeded');
  await page.getByRole('tab', { name: 'Configuration' }).click();
  await smoke.expectText('Default of the bucket');
  if (await page.getByRole('table', { name: 'Tags' }).count()) {
    throw new Error('The upload configuration of a directory bucket lists tags');
  }
  await smoke.screenshot('directory-bucket-upload-configuration');
  await smoke.button('Close').click();
  await page.getByRole('link', { name: /hello\.txt/ }).waitFor();
  await smoke.screenshot('directory-bucket-objects');
  await page.getByRole('link', { name: /hello\.txt/ }).click();
  await smoke.heading('Object overview').waitFor();
  await smoke.expectText('Express One Zone');
  if (await page.getByRole('tab', { name: 'Permissions' }).count()) {
    throw new Error('The object of a directory bucket shows a Permissions tab');
  }
  await smoke.expectText('.s3express-use1-az4.us-east-1.amazonaws.com/hello.txt');
  await smoke.expectText(`arn:aws:s3express:us-east-1:000000000000:bucket/${directoryBucket}/`);
  const navigation = page.getByRole('navigation', { name: 'Service navigation' });
  const activeLink = navigation.locator('a[aria-current="page"]');
  if ((await activeLink.textContent()) !== 'Directory buckets') {
    throw new Error('The object page of a directory bucket highlights another navigation link');
  }
  await smoke.screenshot('directory-bucket-object');
  await smoke.button('Edit metadata').click();
  await smoke.button('Add metadata').click();
  await page.getByRole('button', { name: /Type of metadata 2/ }).click();
  await page.getByRole('option', { name: 'User defined' }).click();
  await smoke.field('Key of metadata 2').fill('team');
  await smoke.field('Value of metadata 2').fill('storage');
  await smoke.button('Save changes').click();
  await smoke.expectText('Successfully edited metadata.');
  await smoke.open(
    `/s3/directory-buckets/${directoryBucket}?tab=properties`,
    smoke.heading('Default encryption'),
  );
  await smoke.screenshot('directory-bucket-properties');
}

async function checkDirectoryAccessPoints(smoke) {
  const { page } = smoke;
  await smoke.open(
    `/s3/directory-buckets/${directoryBucket}?tab=access-points`,
    page.getByText("This bucket doesn't have any access points."),
  );
  await smoke.button('Create access point').click();
  await smoke.field('Base name').fill(`lc-s3a-smoke-ap-${suffix}`);
  await smoke.expectText(`Full access point name: ${directoryAccessPoint}`);
  await page
    .getByRole('radio', { name: /^Limit the scope of this access point using prefixes/ })
    .check();
  await smoke.button('Add prefix').click();
  await page.getByRole('textbox', { name: 'Prefix 1' }).fill('logs/*');
  await smoke.choose('Permissions', 'GetObject');
  await page.keyboard.press('Escape');
  await smoke.screenshot('create-directory-access-point');
  await smoke.button('Create access point for directory bucket').click();
  await smoke.expectText(`Successfully created access point "${directoryAccessPoint}"`);
  await smoke.screenshot('directory-access-points');

  await page.getByRole('link', { name: directoryAccessPoint, exact: true }).click();
  await page.getByRole('tab', { name: 'Permissions' }).click();
  await smoke.heading('Access point scope').waitFor();
  await smoke.expectText('logs/*');
  await smoke.screenshot('directory-access-point-permissions');
  await page.getByRole('button', { name: 'Edit access point scope' }).click();
  await page.getByRole('radio', { name: /^Apply access to the entire bucket/ }).check();
  await smoke.button('Save changes').click();
  await smoke.expectText(`Successfully edited the scope of access point "${directoryAccessPoint}"`);
  await smoke.expectText('No scope. The access point allows all prefixes');
  await smoke.button('Delete').click();
  await smoke.confirmDelete(
    directoryAccessPoint,
    `Successfully deleted access point "${directoryAccessPoint}"`,
  );
}

async function checkDirectoryMetrics(smoke) {
  const { page } = smoke;
  await smoke.open(
    `/s3/directory-buckets/${directoryBucket}?tab=metrics`,
    page.getByText('There are no request metrics filters for this bucket.'),
  );
  await smoke.button('Create filter').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Filter name' }).fill('logs');
  await dialog.getByText('Limit the scope of this filter using a directory').click();
  await dialog.getByRole('textbox', { name: 'Directory' }).fill('logs/');
  await dialog.getByRole('button', { name: 'Create filter' }).click();
  await smoke.expectText('Successfully created filter "logs"');
  await smoke.expectText('Directory logs/');
  await smoke.screenshot('directory-request-metrics');
}

async function checkDirectoryLifecycle(smoke) {
  const { page } = smoke;
  await smoke.open(
    `/s3/directory-buckets/${directoryBucket}?tab=management`,
    page.getByText('There are no lifecycle rules for this bucket.'),
  );
  await smoke.button('Create lifecycle rule').click();
  await smoke.field('Lifecycle rule name').fill('expire-logs');
  await smoke.field('Prefix').fill('logs/');
  await page.getByRole('checkbox', { name: 'Expire current versions of objects' }).check();
  await page.getByRole('spinbutton', { name: 'Days after object creation' }).fill('7');
  await smoke.screenshot('create-directory-lifecycle-rule');
  await smoke.button('Create rule').click();
  await smoke.expectText('Successfully created lifecycle rule "expire-logs"');
  await smoke.expectText('7 days after object creation');
  await smoke.screenshot('directory-lifecycle-rules');
  await smoke.selectRow('expire-logs');
  await smoke.chooseAction('Actions', 'Disable');
  await smoke.expectText('Successfully disabled lifecycle rule "expire-logs"');
}

async function deleteDirectoryBucket(smoke) {
  const { page } = smoke;
  await smoke.open(`/s3/directory-buckets/${directoryBucket}`, smoke.button('Empty'));
  await smoke.button('Empty').click();
  const dialog = page.getByRole('dialog').filter({ visible: true });
  await dialog.getByRole('textbox').fill('permanently delete');
  await dialog.getByRole('button', { name: 'Empty' }).click();
  await smoke.expectText('Objects deleted: 2.');
  await smoke.button('Delete').click();
  await smoke.confirmDelete(directoryBucket, `Successfully deleted bucket "${directoryBucket}"`);
}

async function checkTableBuckets(smoke) {
  const { page } = smoke;
  await smoke.open('/s3/table-buckets/create', smoke.field('Table bucket name'));
  await smoke.field('Table bucket name').fill(tableBucket);
  await smoke.screenshot('create-table-bucket');
  await smoke.button('Create table bucket').click();
  await smoke.expectText(`Successfully created table bucket "${tableBucket}"`);

  await smoke.button('Create table').first().click();
  await smoke.button('Create namespace').click();
  const dialog = page.getByRole('dialog').filter({ visible: true });
  await dialog.getByRole('textbox').fill('sales');
  await smoke.screenshot('create-namespace');
  await dialog.getByRole('button', { name: 'Create namespace' }).click();
  await smoke.expectText('Successfully created namespace "sales"');
  await smoke.choose(/^Namespace/, 'sales');
  await smoke.field('Table name').fill('orders');
  await smoke.button('Add column').click();
  await page.getByRole('textbox', { name: /Column name/ }).fill('id');
  await smoke.button('Add column').click();
  await page
    .getByRole('textbox', { name: /Column name/ })
    .last()
    .fill('price');
  await page.getByRole('combobox', { name: /Type/ }).last().fill('decimal(10,2)');
  await page.keyboard.press('Escape');
  await smoke.screenshot('create-table');
  await smoke.button('Create table').click();
  await smoke.expectText('Successfully created table "orders"');
  await smoke.heading('Table overview').waitFor();
  await smoke.screenshot('table-properties');
  await page.getByRole('tab', { name: 'Schema' }).click();
  await smoke.expectText('decimal(10,2)');
  await smoke.screenshot('table-schema');
  await page.getByRole('tab', { name: 'Maintenance' }).click();
  await smoke.heading('Compaction').waitFor();
  await smoke.screenshot('table-maintenance');
  await smoke.button('Edit').first().click();
  // A save without a change sends nothing
  await dialog.getByRole('spinbutton', { name: 'Target file size (MB)' }).fill('256');
  await smoke.screenshot('edit-compaction');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await smoke.expectText('Successfully edited compaction.');
  await page.getByRole('tab', { name: 'Management' }).click();
  await smoke.heading(/^Table replication status/).waitFor();
  await smoke.screenshot('table-management');
  await smoke.button('Delete').first().click();
  await smoke.confirmDelete('orders', 'Successfully deleted table "orders"');

  await page.getByRole('tab', { name: 'Namespaces' }).click();
  await smoke.selectRow('sales');
  // The first "Delete" is the table bucket's own
  await page.getByRole('button', { name: 'Delete', exact: true }).nth(1).click();
  await smoke.confirmDelete('sales', 'Successfully deleted namespace "sales"');
  await page.getByRole('tab', { name: 'Properties' }).click();
  await smoke.heading('Table bucket overview').waitFor();
  await checkTableBucketSettings(smoke);
  await smoke.button('Delete').first().click();
  await smoke.confirmDelete(tableBucket, `Successfully deleted table bucket "${tableBucket}"`);
}

async function checkTableBucketSettings(smoke) {
  const { page } = smoke;
  const dialog = page.getByRole('dialog').filter({ visible: true });
  await smoke.button('Edit default storage class').click();
  await dialog.getByText('Intelligent-Tiering').click();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await smoke.expectText('Successfully edited the default storage class');
  await smoke.button('Edit server access logging').click();
  await dialog.getByText('Enable', { exact: true }).click();
  await smoke.choose(/Destination bucket/, logBucket);
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await smoke.expectText(`s3://${logBucket}/`);
  await smoke.screenshot('table-bucket-properties');

  await page.getByRole('tab', { name: 'Metrics' }).click();
  await smoke.button('Edit request metrics').click();
  await dialog.getByText('Enabled', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await smoke.expectText('Successfully edited request metrics');
  await smoke.screenshot('table-bucket-metrics');

  await page.getByRole('tab', { name: 'Management' }).click();
  await smoke.button('Create table bucket replication configuration').click();
  await smoke.choose(/Destination table bucket 1/, replicaBucket);
  await dialog.getByText('Publish metrics').click();
  await dialog.getByRole('textbox', { name: 'IAM role ARN' }).fill(REPLICATION_ROLE);
  await smoke.screenshot('create-table-replication');
  await dialog.getByRole('button', { name: 'Create replication configuration' }).click();
  await smoke.expectText('Successfully saved the table bucket replication configuration');
  await page.getByRole('rowheader', { name: replicaBucket, exact: true }).waitFor();
  await smoke.screenshot('table-bucket-replication');
}

async function checkVectorBuckets(smoke) {
  const { page } = smoke;
  await smoke.open('/s3/vector-buckets/create', smoke.field('Vector bucket name'));
  await smoke.field('Vector bucket name').fill(vectorBucket);
  await smoke.button('Create vector bucket').click();
  await smoke.expectText(`Successfully created vector bucket "${vectorBucket}"`);

  await smoke.button('Create vector index').first().click();
  await smoke.field('Vector index name').fill('movies');
  await page.getByRole('spinbutton', { name: 'Dimension' }).fill('3');
  await smoke.button('Add full-text search field').click();
  await smoke.field('Metadata key 1').fill('plot');
  await smoke.screenshot('create-vector-index');
  await smoke.button('Create vector index').click();
  await smoke.expectText('Successfully created vector index "movies"');

  const dialog = page.getByRole('dialog').filter({ visible: true });
  const vectors = {
    near: ['[1, 1, 1]', 'a ship lost in space'],
    far: ['[1, 0, 0]', 'a quiet village'],
  };
  for (const [key, [data, plot]] of Object.entries(vectors)) {
    await smoke.button('Put vector').first().click();
    await dialog.getByRole('textbox', { name: 'Key' }).fill(key);
    await dialog.getByRole('textbox', { name: 'Vector data' }).fill(data);
    await dialog
      .getByRole('textbox', { name: /Metadata/ })
      .fill(JSON.stringify({ genre: 'drama', plot }));
    if (key === 'near') await smoke.screenshot('put-vector');
    await dialog.getByRole('button', { name: 'Put vector' }).click();
    await smoke.expectText(`Successfully put vector "${key}"`);
  }
  await page.getByRole('button', { name: 'near', exact: true }).click();
  await dialog.getByText('Vector data (3)').waitFor();
  await smoke.screenshot('view-vector');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await smoke.screenshot('vectors');

  await page.getByRole('tab', { name: 'Query' }).click();
  await smoke.field('Vector key').fill('near');
  await page.getByRole('textbox', { name: /Metadata filter/ }).fill('{"genre": "drama"}');
  await smoke.button('Run query').click();
  await smoke.heading(/^Results/).waitFor();
  await smoke.screenshot('query-vectors');
  await checkTextQuery(smoke);
  await smoke.button('Delete index').click();
  await smoke.confirmDelete('movies', 'Successfully deleted vector index "movies"');
  // A tab click right after the delete can be lost while the page settles
  await smoke.open(
    `/s3/vector-buckets/${vectorBucket}?tab=properties`,
    smoke.heading('Vector bucket overview'),
  );
  await checkVectorLogging(smoke);
  await smoke.button('Delete').first().click();
  await smoke.confirmDelete(vectorBucket, `Successfully deleted vector bucket "${vectorBucket}"`);
}

/** Waits until the emulator has built the full-text search field, then searches it. */
async function checkTextQuery(smoke) {
  const { page } = smoke;
  const indexPath = `/vector-buckets/${vectorBucket}/indexes/movies`;
  for (let poll = 0; poll < ACTIVE_POLLS; poll++) {
    const { index } = await s3Api('GET', indexPath);
    if (index.textSearchFields[0]?.status === 'ACTIVE') break;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  await smoke.open(
    `/s3${indexPath}?tab=query`,
    page.getByRole('radio', { name: 'No query vector (full-text search only)' }),
  );
  await page.getByText('No query vector (full-text search only)').click();
  await smoke.choose(/Full-text search field/, 'plot');
  await smoke.field('Search text').fill('space');
  await smoke.button('Run query').click();
  await smoke.expectText('Best text match first.');
  await page.getByRole('rowheader', { name: 'near', exact: true }).waitFor();
  await smoke.screenshot('text-query');
  await page.getByRole('tab', { name: 'Properties' }).click();
  await smoke.heading(/^Full-text search fields/).waitFor();
  await smoke.expectText('Active');
  await smoke.screenshot('vector-index-properties');
}

async function checkVectorLogging(smoke) {
  const { page } = smoke;
  await smoke.expectText('Enhanced');
  await smoke.button('Edit server access logging').click();
  const dialog = page.getByRole('dialog').filter({ visible: true });
  await dialog.getByText('Enable', { exact: true }).click();
  await smoke.choose(/Destination bucket/, logBucket);
  await dialog.getByRole('textbox').fill('vectors/');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await smoke.expectText('Successfully edited server access logging');
  await smoke.expectText(`s3://${logBucket}/vectors/`);
  await smoke.screenshot('vector-bucket-properties');
}

async function createLogBucket() {
  await s3Api('POST', '/buckets', { name: logBucket });
}

async function cleanUpVectorBucket() {
  await s3Api('DELETE', `/vector-buckets/${vectorBucket}/indexes/movies`);
  await s3Api('DELETE', `/vector-buckets/${vectorBucket}`);
}

async function cleanUpTableBucket() {
  const path = `/table-buckets/${tableBucket}`;
  await s3Api('DELETE', `${path}/tables/sales/orders`);
  await s3Api('DELETE', `${path}/namespaces/sales`);
  await s3Api('DELETE', `${path}/replication`);
  await s3Api('DELETE', path);
  await s3Api('DELETE', `/table-buckets/${replicaBucket}`);
}

async function cleanUp() {
  await cleanUpTableBucket();
  await cleanUpVectorBucket();
  await s3Api('DELETE', `/buckets/${logBucket}`);
  await s3Api('DELETE', `/access-points/${directoryAccessPoint}`);
  await s3Api('POST', `/directory-buckets/${directoryBucket}/empty`);
  await s3Api('DELETE', `/directory-buckets/${directoryBucket}`);
}

await runSmoke({
  name: 'bucket-types',
  warmUpPaths: ['/s3/directory-buckets', '/s3/table-buckets', '/s3/vector-buckets'],
  steps: {
    'directory buckets': checkDirectoryBuckets,
    'directory access points': checkDirectoryAccessPoints,
    'directory metrics': checkDirectoryMetrics,
    'directory lifecycle': checkDirectoryLifecycle,
    'delete directory bucket': deleteDirectoryBucket,
    'table buckets': async (smoke) => {
      await createLogBucket();
      await s3Api('POST', '/table-buckets', { name: replicaBucket });
      await checkTableBuckets(smoke);
    },
    'vector buckets': checkVectorBuckets,
  },
  cleanUp,
});
