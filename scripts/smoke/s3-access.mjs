// Browser smoke test for the S3 "Access management and security" pages. Needs the API, the web dev
// server and the emulator. It names its resources lc-s3a-smoke-* and deletes them at the end.
// Usage: node scripts/smoke/s3-access.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { removeBucket, runSmoke, s3Api, uniqueSuffix } from './lib/s3-smoke.mjs';

const suffix = uniqueSuffix();
const bucket = `lc-s3a-smoke-${suffix}`;
const accessPoint = `lc-s3a-smoke-ap-${suffix}`;

async function checkAccessPoints(smoke) {
  const { page } = smoke;
  await s3Api('POST', '/buckets', { name: bucket });
  await smoke.open(
    `/s3/buckets/${bucket}?tab=access-points`,
    page.getByText("This bucket doesn't have any access points."),
  );
  await smoke.screenshot('bucket-access-points-empty');
  await smoke.button('Create access point').click();
  await smoke.field('Access Point name').fill(accessPoint);
  await page.getByText(bucket, { exact: true }).first().waitFor();
  await smoke.screenshot('create-access-point');
  await smoke.button('Create access point').click();
  await smoke.expectText(`Successfully created access point "${accessPoint}"`);
  await smoke.screenshot('access-points');

  await page.getByRole('link', { name: accessPoint, exact: true }).click();
  await smoke.heading('Access Point overview').waitFor();
  await smoke.screenshot('access-point-properties');
  await page.getByRole('tab', { name: 'Permissions' }).click();
  await smoke.heading('Access point policy').waitFor();
  await smoke.screenshot('access-point-permissions');
  await smoke.button('Edit').click();
  const { accessPoint: stored } = await s3Api('GET', `/access-points/${accessPoint}`);
  await smoke.typeIntoCodeEditor(
    JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: 'arn:aws:iam::000000000000:root' },
          Action: 's3:GetObject',
          Resource: `${stored.arn}/object/*`,
        },
      ],
    }),
  );
  await smoke.screenshot('edit-access-point-policy');
  await smoke.button('Save changes').click();
  await smoke.expectText('Successfully edited access point policy.');

  await smoke.button('Delete').click();
  await smoke.confirmDelete(accessPoint, `Successfully deleted access point "${accessPoint}"`);
}

async function checkAccountSettings(smoke) {
  const { page } = smoke;
  await smoke.open('/s3/settings', smoke.heading('Block Public Access settings for this account'));
  await smoke.screenshot('account-settings');
  await smoke.button('Edit').click();
  await smoke.button('Save changes').waitFor();
  // Left as they are: the settings are account-wide, and other scripts store public policies
  await smoke.screenshot('edit-account-settings');
  await smoke.button('Save changes').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('confirm');
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await smoke.expectText('Successfully edited Block Public Access settings for this account.');
}

async function cleanUp() {
  await s3Api('DELETE', `/access-points/${accessPoint}`);
  await removeBucket(bucket);
}

await runSmoke({
  name: 'access',
  warmUpPaths: ['/s3/ap', '/s3/ap/create', '/s3/settings'],
  steps: { 'access points': checkAccessPoints, 'account settings': checkAccountSettings },
  cleanUp,
});
