// Browser smoke test for the S3 "Storage management and insights" pages. Needs the API, the web
// dev server and the emulator. It names its resources lc-s3a-smoke-* and deletes them at the end,
// except its Batch Operations job: S3 keeps jobs and has no delete for them.
// Usage: node scripts/smoke/s3-management.mjs [screenshot directory]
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

const suffix = uniqueSuffix();
const source = `lc-s3a-smoke-src-${suffix}`;
const target = `lc-s3a-smoke-dst-${suffix}`;
const roleName = `lc-s3a-smoke-role-${suffix}`;
const dashboard = `lc-s3a-smoke-lens-${suffix}`;

async function checkBatchOperations(smoke) {
  const { page } = smoke;
  for (const bucket of [source, target]) await s3Api('POST', '/buckets', { name: bucket });
  for (const key of ['logs/1.txt', 'logs/2.txt', 'other.txt']) {
    await putTextObject(source, key, key);
  }

  await smoke.open('/s3/jobs/create', smoke.heading('Object list source'));
  await smoke.choose(/Source bucket/, source);
  await smoke.field('Object key prefix').fill('logs/');
  await smoke.screenshot('create-job-object-list');
  await smoke.button('Next').click();
  await smoke.field('Copy destination').fill(`s3://${target}/copied`);
  await smoke.screenshot('create-job-operation');
  await smoke.button('Next').click();
  await smoke.field('Description').fill('Smoke test copy');
  await page.getByRole('radio', { name: 'All tasks' }).check();
  await smoke.field('Path to completion report destination').fill(`s3://${target}/reports`);
  await smoke.field('Service role name').fill(roleName);
  await smoke.screenshot('create-job-options');
  await smoke.button('Next').click();
  await smoke.button('Create job').waitFor();
  await smoke.screenshot('create-job-review');
  await smoke.button('Create job').click();
  await smoke.expectText('Awaiting your confirmation to run');
  await smoke.screenshot('job-awaiting-confirmation');

  await smoke.button('Run job').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Run job' }).click();
  await smoke.expectText('100%');
  await page.getByText('Complete', { exact: true }).first().waitFor();
  await smoke.screenshot('job-complete');
  const copied = await s3Api('GET', `/buckets/${target}/objects?prefix=copied%2Flogs%2F`);
  if (copied.objects.length !== 2) {
    throw new Error(`Expected 2 copied objects: ${JSON.stringify(copied.objects)}`);
  }

  await smoke.open('/s3/jobs', page.getByText('Smoke test copy').first());
  await smoke.screenshot('jobs');
}

async function checkStorageLens(smoke) {
  const { page } = smoke;
  await smoke.open('/s3/lens', smoke.heading('Dashboards'));
  await smoke.button('Create dashboard').first().click();
  await smoke.field('Dashboard name').fill(dashboard);
  await page.getByRole('radio', { name: 'Include specific buckets' }).check();
  await smoke.choose(/Buckets to include/, source);
  await page.keyboard.press('Escape');
  await page.getByRole('radio', { name: /^Advanced tier/ }).click();
  await page.getByRole('checkbox', { name: /^Prefix aggregation/ }).check();
  await page.getByRole('checkbox', { name: /^Default metrics report/ }).check();
  await smoke.choose(/Destination bucket/, target);
  await smoke.screenshot('create-dashboard');
  await smoke.button('Create dashboard').click();
  await smoke.expectText(`Successfully created dashboard "${dashboard}"`);
  await smoke.expectText('Advanced tier');
  await smoke.screenshot('dashboard');

  await smoke.button('Edit').click();
  await page.getByRole('radio', { name: /^Free tier/ }).click();
  await smoke.screenshot('edit-dashboard');
  await smoke.button('Save changes').click();
  await smoke.expectText(`Successfully edited dashboard "${dashboard}"`);
  await smoke.expectText('Free tier');

  await smoke.open('/s3/lens', page.getByRole('link', { name: dashboard }));
  await smoke.screenshot('dashboards');
  await smoke.selectRow(dashboard);
  await smoke.button('Delete').click();
  await smoke.confirmDelete(dashboard, `Successfully deleted dashboard "${dashboard}"`);
}

async function cleanUp() {
  await s3Api('DELETE', `/storage-lens/${dashboard}`);
  await removeBucket(source);
  await removeBucket(target);
  await removeRole(roleName);
}

await runSmoke({
  name: 'management',
  warmUpPaths: ['/s3/jobs', '/s3/jobs/create', '/s3/lens', '/s3/lens/create'],
  steps: { 'Batch Operations': checkBatchOperations, 'Storage Lens': checkStorageLens },
  cleanUp,
});
