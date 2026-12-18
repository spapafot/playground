// Browser smoke test for S3 file systems. Needs the API, the web dev server and the emulator. It
// names its resources lc-s3a-smoke-* and deletes them at the end.
// Usage: node scripts/smoke/s3-file-systems.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import {
  putTextObject,
  removeBucket,
  removeRole,
  runSmoke,
  s3Api,
  uniqueSuffix,
} from './lib/s3-smoke.mjs';

const bucket = `lc-s3a-smoke-files-${uniqueSuffix()}`;
const roleName = bucket;

async function checkCreate(smoke) {
  const { page } = smoke;
  await s3Api('POST', '/buckets', { name: bucket, versioning: true });
  await putTextObject(bucket, 'data/hello.txt', 'hello');
  await smoke.open(
    `/s3/buckets/${bucket}?tab=file-systems`,
    page.getByText("This bucket doesn't have any file systems."),
  );
  await smoke.screenshot('bucket-tab');
  await smoke.button('Create file system').click();
  await smoke.field('S3 bucket or prefix').fill(`s3://${bucket}/data/`);
  await smoke.field(/File system name/).fill('smoke');
  await smoke.field('Service role name').fill(roleName);
  await smoke.expectText(/Creates \d+ mount targets/);
  await smoke.screenshot('create-file-system');
  await smoke.button('Create file system').click();
  await smoke.expectText('Successfully created file system');
  await page.getByText('Available', { exact: true }).waitFor();
  await smoke.screenshot('overview');
}

async function checkTabs(smoke) {
  const { page } = smoke;
  const dialog = page.getByRole('dialog').filter({ visible: true });
  await page.getByRole('tab', { name: 'Access points', exact: true }).click();
  await smoke.button('Create access point').click();
  await smoke.field(/^Name/).fill('app');
  await smoke.field(/Root directory path/).fill('/app');
  await page.getByRole('checkbox', { name: 'Enforce a POSIX user' }).check();
  await page.getByRole('spinbutton', { name: 'User ID', exact: true }).fill('1000');
  await page.getByRole('spinbutton', { name: 'Group ID', exact: true }).fill('1000');
  await page.getByRole('checkbox', { name: 'Create the root directory' }).check();
  await page.getByRole('spinbutton', { name: 'Owner user ID' }).fill('1000');
  await page.getByRole('spinbutton', { name: 'Owner group ID' }).fill('1000');
  await smoke.screenshot('create-access-point');
  await smoke.button('Create access point').click();
  await smoke.expectText('Successfully created access point');
  await page.getByText('/app', { exact: true }).waitFor();
  await smoke.screenshot('access-points');
  await page.getByRole('row').filter({ hasText: '/app' }).getByRole('link').click();
  await smoke.heading('Root directory').waitFor();
  await smoke.expectText('755');
  await smoke.screenshot('access-point');
  await page.getByRole('link', { name: 'Access points', exact: true }).click();

  await page.getByRole('tab', { name: 'Mount targets' }).click();
  await page
    .getByRole('radio', { name: /Select fsmt-/ })
    .first()
    .check();
  await smoke.screenshot('mount-targets');
  await smoke.button('Edit').click();
  await dialog.getByText('Security groups', { exact: true }).waitFor();
  await smoke.screenshot('edit-mount-target');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await smoke.button('Delete').nth(0).waitFor();
  await page.getByRole('button', { name: 'Delete', exact: true }).nth(1).click();
  await smoke.confirmDelete('confirm', 'Successfully deleted mount target');
  await smoke.button('Create mount target').click();
  await dialog.getByText('Subnet ID').waitFor();
  await smoke.screenshot('create-mount-target');
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('tab', { name: 'Synchronization' }).click();
  await smoke.expectText('The default rules apply.');
  await smoke.button('Edit').click();
  await dialog.getByRole('button', { name: 'Add rule' }).click();
  await dialog
    .getByRole('textbox', { name: /Prefix/ })
    .nth(1)
    .fill('logs/');
  await smoke.screenshot('edit-synchronization');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await smoke.expectText('Successfully edited the synchronization rules.');
  await page.getByText('logs/', { exact: true }).waitFor();
  await smoke.screenshot('synchronization');

  await page.getByRole('tab', { name: 'Permissions' }).click();
  // The tab follows the URL, so the Synchronization tab and its Edit stay a moment after the click
  await smoke.heading('File system policy').waitFor();
  await smoke.button('Edit').click();
  await smoke.heading('Edit file system policy').waitFor();
  const arn = await page
    .getByText(/^arn:aws:s3files:/)
    .first()
    .innerText();
  await smoke.typeIntoCodeEditor(
    JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        { Effect: 'Allow', Principal: '*', Action: 's3files:ClientMount', Resource: arn.trim() },
      ],
    }),
  );
  await smoke.button('Save changes').click();
  await smoke.expectText('Successfully edited file system policy.');
  await smoke.screenshot('permissions');
}

async function checkDelete(smoke) {
  const { page } = smoke;
  await smoke.open('/s3/file-systems', page.getByRole('link', { name: /^fs-/ }).first());
  await smoke.screenshot('file-systems');
  await page.getByRole('row').filter({ hasText: bucket }).getByRole('radio').check();
  await smoke.button('Delete').click();
  await smoke.confirmDelete('confirm', 'Successfully deleted file system');
}

async function cleanUp() {
  const { fileSystems } = await s3Api('GET', `/file-systems?bucketName=${bucket}`);
  for (const { id } of fileSystems) await s3Api('DELETE', `/file-systems/${id}`);
  await removeBucket(bucket);
  await removeRole(roleName);
}

await runSmoke({
  name: 'file-systems',
  warmUpPaths: ['/s3/file-systems', '/s3/file-systems/create'],
  steps: {
    'create from the bucket': checkCreate,
    'access points, mount targets, synchronization and policy': checkTabs,
    'list and delete': checkDelete,
  },
  cleanUp,
});
