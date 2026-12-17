// Browser smoke test for the S3 bucket types beside general purpose buckets. Needs the API, the
// web dev server and the emulator. It names its resources lc-s3a-smoke-* and deletes them at the
// end.
// Usage: node scripts/smoke/s3-bucket-types.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { putTextObject, runSmoke, s3Api, uniqueSuffix } from './lib/s3-smoke.mjs';

const suffix = uniqueSuffix();
const directoryBase = `lc-s3a-smoke-${suffix}`;
const directoryBucket = `${directoryBase}--use1-az4--x-s3`;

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
  await putTextObject(directoryBucket, 'hello.txt', 'hello');
  await page.getByRole('link', { name: directoryBucket, exact: true }).click();
  await page.getByRole('link', { name: /hello\.txt/ }).waitFor();
  await smoke.screenshot('directory-bucket-objects');
  await page.getByRole('link', { name: /hello\.txt/ }).click();
  await smoke.heading('Object overview').waitFor();
  await smoke.screenshot('directory-bucket-object');
  await smoke.open(
    `/s3/directory-buckets/${directoryBucket}?tab=properties`,
    smoke.heading('Default encryption'),
  );
  await smoke.screenshot('directory-bucket-properties');

  await smoke.button('Empty').click();
  const dialog = page.getByRole('dialog').filter({ visible: true });
  await dialog.getByRole('textbox').fill('permanently delete');
  await dialog.getByRole('button', { name: 'Empty' }).click();
  await smoke.expectText('Objects deleted: 2.');
  await smoke.button('Delete').click();
  await smoke.confirmDelete(directoryBucket, `Successfully deleted bucket "${directoryBucket}"`);
}

async function cleanUp() {
  await s3Api('POST', `/directory-buckets/${directoryBucket}/empty`);
  await s3Api('DELETE', `/directory-buckets/${directoryBucket}`);
}

await runSmoke({
  name: 'bucket-types',
  warmUpPaths: ['/s3/directory-buckets', '/s3/directory-buckets/create'],
  steps: { 'directory buckets': checkDirectoryBuckets },
  cleanUp,
});
