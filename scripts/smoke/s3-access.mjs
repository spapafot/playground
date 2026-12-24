// Browser smoke test for the S3 "Access management and security" pages. Needs the API, the web dev
// server and the emulator. It names its resources lc-s3a-smoke-* and deletes them at the end.
// Usage: node scripts/smoke/s3-access.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { removeBucket, removeRole, runSmoke, s3Api, uniqueSuffix } from './lib/s3-smoke.mjs';

const suffix = uniqueSuffix();
const bucket = `lc-s3a-smoke-${suffix}`;
const accessPoint = `lc-s3a-smoke-ap-${suffix}`;
const grantsRole = `lc-s3a-smoke-grants-${suffix}`;
// The account has one Access Grants instance, so cleanup must not delete one it did not create
let hasOwnGrantsInstance = false;
// What the account had before the account settings step, once that step has read it
let savedBlockPublicAcls = null;
const analyzer = `lc-s3a-smoke-analyzer-${suffix}`;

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
  // The settings are account-wide and other scripts store public policies, so only the setting for
  // new ACLs changes, and the clean-up puts it back
  const { settings } = await s3Api('GET', '/account-settings');
  savedBlockPublicAcls = settings.publicAccessBlock.blockPublicAcls;
  await page.getByRole('checkbox', { name: /granted through new access control lists/ }).click();
  await smoke.screenshot('edit-account-settings');
  await smoke.button('Save changes').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('confirm');
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await smoke.expectText('Successfully edited Block Public Access settings for this account.');
}

async function checkAccessGrants(smoke) {
  const { page } = smoke;
  const { instance } = await s3Api('GET', '/access-grants/instance');
  if (instance) throw new Error('Delete the S3 Access Grants instance of the emulator first.');
  await smoke.open('/s3/access-grants', smoke.button('Create S3 Access Grants instance'));
  await smoke.screenshot('access-grants-none');
  hasOwnGrantsInstance = true;
  await smoke.button('Create S3 Access Grants instance').click();
  await smoke.button('Create instance').click();
  await smoke.expectText('Successfully created S3 Access Grants instance.');

  await page.getByRole('tab', { name: 'Locations' }).click();
  await smoke.button('Register location').click();
  await smoke.field('Location scope').fill(`s3://${bucket}`);
  await smoke.field('Service role name').fill(grantsRole);
  await smoke.screenshot('register-location');
  await smoke.button('Register location').click();
  await smoke.expectText(`Successfully registered location "s3://${bucket}"`);
  await page.getByRole('rowheader', { name: `s3://${bucket}`, exact: true }).waitFor();
  await smoke.screenshot('access-grants-locations');
  await page
    .getByRole('radio', { name: /^Select / })
    .first()
    .check();
  await smoke.button('Edit IAM role').click();
  const dialog = page.getByRole('dialog').filter({ visible: true });
  await dialog.getByText(grantsRole).first().waitFor();
  await smoke.screenshot('edit-location-role');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await smoke.button('Manage tags').click();
  await dialog.getByRole('button', { name: 'Add new tag' }).click();
  await dialog.getByRole('textbox', { name: 'Key' }).fill('team');
  await smoke.screenshot('location-tags');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await smoke.expectText('Successfully edited tags.');

  await page.getByRole('tab', { name: 'Grants', exact: true }).click();
  await smoke.button('Create grant').click();
  await smoke.choose(/Location/, `s3://${bucket}`);
  await smoke.field(/Subprefix/).fill('reports/*');
  await page.getByRole('checkbox', { name: /^Write/ }).check();
  await page.getByRole('radio', { name: 'Directory group' }).check();
  await smoke.field('Group name').fill('finance-analysts');
  await smoke.expectText(`s3://${bucket}/reports/*`);
  await smoke.screenshot('create-grant');
  await smoke.button('Create grant').click();
  await smoke.expectText('Successfully created grant');
  await page.getByText('finance-analysts').waitFor();
  await smoke.screenshot('access-grants');
  await page.getByRole('tab', { name: 'Properties' }).click();
  await smoke.heading('Instance overview').waitFor();
  await smoke.screenshot('access-grants-properties');

  await page.getByRole('tab', { name: 'Grants', exact: true }).click();
  await page
    .getByRole('radio', { name: /^Select / })
    .first()
    .check();
  await smoke.button('Delete').click();
  await smoke.confirmDelete('confirm', 'Successfully deleted grant');
}

async function checkAccessAnalyzer(smoke) {
  const { page } = smoke;
  const { analyzer: existing } = await s3Api('GET', '/access-analyzer');
  if (existing) throw new Error('Delete the account analyzer of the emulator first.');
  await smoke.open('/s3/access-analyzer', smoke.button('Create analyzer'));
  await smoke.button('Create analyzer').click();
  const dialog = page.getByRole('dialog').filter({ visible: true });
  await dialog.getByRole('textbox', { name: 'Name' }).fill(analyzer);
  await smoke.screenshot('create-analyzer');
  await dialog.getByRole('button', { name: 'Create analyzer' }).click();
  await smoke.expectText(`Successfully created analyzer "${analyzer}"`);
  await smoke.expectText('No bucket policy allows public access.');
  await smoke.screenshot('access-analyzer-empty');

  // Another account may write to the bucket, which the analyzer reports as cross-account access
  await s3Api('PUT', `/buckets/${bucket}/policy`, {
    policy: JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: 'arn:aws:iam::111122223333:root' },
          Action: 's3:PutObject',
          Resource: `arn:aws:s3:::${bucket}/*`,
        },
      ],
    }),
  });
  await smoke.open(`/s3/buckets/${bucket}?tab=permissions`, smoke.heading('Permissions overview'));
  await smoke.expectText('Cross-account access: Write');
  await smoke.screenshot('bucket-access-finding');

  await smoke.open('/s3/buckets', page.getByText('External access summary'));
  await page.getByText('External access summary').click();
  await page.getByText('Buckets with public access').waitFor();
  await smoke.screenshot('external-access-summary');
  await page.getByRole('link', { name: /^US East/ }).click();
  await smoke.heading('Public access findings').waitFor();

  await smoke.button('Delete analyzer').click();
  await smoke.confirmDelete(analyzer, `Successfully deleted analyzer "${analyzer}"`);
}

async function removeGrantsInstance() {
  for (const collection of ['grants', 'locations']) {
    const response = await s3Api('GET', `/access-grants/${collection}`);
    for (const { id } of response?.[collection] ?? []) {
      await s3Api('DELETE', `/access-grants/${collection}/${id}`);
    }
  }
  await s3Api('DELETE', '/access-grants/instance');
}

async function cleanUp() {
  if (savedBlockPublicAcls !== null) {
    await s3Api('PUT', '/account-settings/public-access-block', {
      blockPublicAcls: savedBlockPublicAcls,
    });
  }
  if (hasOwnGrantsInstance) await removeGrantsInstance();
  await removeRole(grantsRole);
  await s3Api('DELETE', `/access-analyzer/analyzers/${analyzer}`);
  await s3Api('DELETE', `/access-points/${accessPoint}`);
  await removeBucket(bucket);
}

await runSmoke({
  name: 'access',
  warmUpPaths: [
    '/s3/ap',
    '/s3/ap/create',
    '/s3/access-grants',
    '/s3/access-analyzer',
    '/s3/settings',
  ],
  steps: {
    'access points': checkAccessPoints,
    'Access Grants': checkAccessGrants,
    'IAM Access Analyzer': checkAccessAnalyzer,
    'account settings': checkAccountSettings,
  },
  cleanUp,
});
