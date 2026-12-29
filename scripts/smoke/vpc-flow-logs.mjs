// Browser smoke test for VPC flow logs. Needs the API, the web dev server and the emulator
// running. Usage: node scripts/smoke/vpc-flow-logs.mjs [screenshot directory]
//
// It creates its own VPC and subnet in 10.240.0.0/16-10.249.0.0/16 and a bucket through the API.
// From the pages it creates a flow log to CloudWatch Logs with a new role and one to S3 with
// Parquet files and a custom format, tags one and deletes it. Clean-up deletes the VPC, bucket, log group and role.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const FIRST_SECOND_OCTET = 240;
const SECOND_OCTET_COUNT = 10;

const suffix = uniqueSuffix();
const prefix = `lc-vpc-smoke-fl-${suffix}`;
const secondOctet = FIRST_SECOND_OCTET + Math.floor(Math.random() * SECOND_OCTET_COUNT);
const logGroupName = `/${prefix}`;
const roleName = `${prefix}-role`;
const bucketName = `${prefix}-bucket`;

/** What the walk created, so clean-up deletes it even when a step fails. */
const created = { vpcId: null, subnetId: null };

async function createResources() {
  const vpcResponse = await api('POST', '/vpc/vpcs', {
    name: `${prefix}-vpc`,
    cidrBlock: `10.${secondOctet}.0.0/16`,
  });
  created.vpcId = (await vpcResponse.json()).vpc.vpcId;
  const subnetResponse = await api('POST', '/vpc/subnets', {
    vpcId: created.vpcId,
    subnets: [{ name: `${prefix}-subnet`, cidrBlock: `10.${secondOctet}.1.0/24` }],
  });
  created.subnetId = (await subnetResponse.json()).subnets[0].subnetId;
  await api('POST', '/s3/buckets', { name: bucketName });
}

async function walkCloudWatchLogs({ page, log, openPage, screenshot, expectText }) {
  await openPage(`/vpc/vpcs/${created.vpcId}`);
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Create flow log' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(`${prefix}-all`);
  await page.getByRole('combobox', { name: /^Destination log group/ }).fill(logGroupName);
  await page.getByRole('textbox', { name: /^Service role name/ }).fill(roleName);
  await screenshot('create-flow-log');
  await page.getByRole('button', { name: 'Create flow log', exact: true }).click();
  await expectText(/Flow log fl-\w+ was created\./);
  await page.getByRole('link', { name: logGroupName }).waitFor();
  await page.waitForLoadState('networkidle');
  await screenshot('vpc-flow-logs');
  log('Created a flow log to CloudWatch Logs with a new role');
}

async function walkS3({ page, log, openPage, screenshot, expectText }) {
  await openPage(`/vpc/subnets/${created.subnetId}`);
  await page.getByRole('tab', { name: 'Flow logs' }).waitFor();
  await page.getByRole('button', { name: 'Create flow log' }).first().click();
  await page.getByRole('radio', { name: '1 minute' }).check();
  await page.getByRole('radio', { name: 'Send to an Amazon S3 bucket' }).check();
  await page
    .getByRole('combobox', { name: /^S3 bucket ARN/ })
    .fill(`arn:aws:s3:::${bucketName}/subnet/`);
  await page.getByRole('radio', { name: 'Parquet' }).check();
  await page.getByRole('radio', { name: 'Custom format' }).check();
  await page.getByRole('button', { name: /^Log fields/ }).click();
  await page.getByRole('option', { name: 'vpc-id', exact: true }).click();
  await page.keyboard.press('Escape');
  await screenshot('create-flow-log-s3');
  await page.getByRole('button', { name: 'Create flow log', exact: true }).click();
  await expectText(/Flow log fl-\w+ was created\./);
  await page.getByRole('link', { name: `arn:aws:s3:::${bucketName}/subnet/` }).waitFor();
  await page.getByText('Parquet', { exact: true }).waitFor();
  await screenshot('subnet-flow-logs');
  log('Created a flow log to S3 with Parquet files and a custom format');
}

async function walkDelete({ page, log, screenshot, expectText, confirmDeletion }) {
  await page.getByRole('radio', { name: /^Select fl-/ }).check();
  await page.getByRole('button', { name: 'Flow log actions' }).click();
  await page.getByRole('menuitem', { name: 'Manage tags' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Flow log actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete flow log' }).click();
  await confirmDeletion();
  await expectText(/Flow log fl-\w+ was deleted\./);
  await expectText('No flow logs');
  await screenshot('flow-log-deleted');
  log('Deleted a flow log');
}

async function cleanUp() {
  if (created.vpcId) await api('DELETE', `/vpc/vpcs/${created.vpcId}`);
  await api('POST', `/s3/buckets/${bucketName}/empty`);
  await api('DELETE', `/s3/buckets/${bucketName}`);
  await api('DELETE', `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`);
  await api('DELETE', `/iam/roles/${roleName}`);
}

await runSmoke({
  name: 'vpc-flow-logs',
  warmUpPaths: ['/vpc/vpcs', '/vpc/subnets', '/vpc/flow-logs/create'],
  async walk(tools) {
    await createResources();
    await walkCloudWatchLogs(tools);
    await walkS3(tools);
    await walkDelete(tools);
  },
  cleanUp,
});
