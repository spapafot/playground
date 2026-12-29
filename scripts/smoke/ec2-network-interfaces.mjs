// Browser smoke test for the settings of network interfaces: creates one with prefixes and idle
// timeouts, adds IPv6 prefixes and a flow log, gives an instance's interface an Elastic IP
// address, a public hostname type and ENA Express, and changes its ENA queues once the instance
// is stopped. Needs the API, the web dev server and the emulator running. It makes a VPC with an
// IPv6 range, an instance, an Elastic IP address and a bucket, and removes them.
// Usage: node scripts/smoke/ec2-network-interfaces.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_ENDPOINT and EMULATOR_DIR (default ~/.aws/emulator).
import { setTimeout as sleep } from 'node:timers/promises';
import {
  AllocateAddressCommand,
  CreateSubnetCommand,
  CreateVpcCommand,
  DeleteFlowLogsCommand,
  DeleteNetworkInterfaceCommand,
  DeleteSubnetCommand,
  DeleteVpcCommand,
  DescribeFlowLogsCommand,
  DescribeImagesCommand,
  DescribeInstancesCommand,
  DescribeNetworkInterfacesCommand,
  DescribeVpcsCommand,
  ReleaseAddressCommand,
  RunInstancesCommand,
  StopInstancesCommand,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';

import { createEmulatorEc2Client } from './lib/emulator-clients.mjs';
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

// Offers ENA Express and a number of ENA queues, which most types lack
const INSTANCE_TYPE = 'c6i.8xlarge';
const POLL_INTERVAL_MS = 500;
const WAIT_TIMEOUT_MS = 60_000;

const ec2 = createEmulatorEc2Client();
const prefix = `lc-ec2-eni-${uniqueSuffix()}`;
const bucketName = `${prefix}-flow-logs`;
const nameTag = (resourceType, name) => [
  { ResourceType: resourceType, Tags: [{ Key: 'Name', Value: `${prefix}-${name}` }] },
];

async function waitUntil(description, read) {
  const deadline = Date.now() + WAIT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const value = await read();
    if (value) return value;
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error(`Timed out waiting for ${description}`);
}

async function describeInstance(instanceId) {
  const { Reservations } = await ec2.send(
    new DescribeInstancesCommand({ InstanceIds: [instanceId] }),
  );
  return Reservations[0].Instances[0];
}

function waitForState(instanceId, state) {
  return waitUntil(`${instanceId} to be ${state}`, async () => {
    const instance = await describeInstance(instanceId);
    return instance.State.Name === state ? instance : null;
  });
}

const { Vpc: vpc } = await ec2.send(
  new CreateVpcCommand({
    CidrBlock: '10.83.0.0/16',
    AmazonProvidedIpv6CidrBlock: true,
    TagSpecifications: nameTag('vpc', 'vpc'),
  }),
);
const ipv6Block = await waitUntil('the IPv6 range', async () => {
  const { Vpcs } = await ec2.send(new DescribeVpcsCommand({ VpcIds: [vpc.VpcId] }));
  const [association] = Vpcs[0].Ipv6CidrBlockAssociationSet ?? [];
  return association?.Ipv6CidrBlockState.State === 'associated' && association.Ipv6CidrBlock;
});
const { Subnet: subnet } = await ec2.send(
  new CreateSubnetCommand({
    VpcId: vpc.VpcId,
    CidrBlock: '10.83.0.0/24',
    Ipv6CidrBlock: ipv6Block.replace('/56', '/64'),
  }),
);
const { Images: images } = await ec2.send(
  new DescribeImagesCommand({
    Owners: ['amazon'],
    Filters: [
      { Name: 'architecture', Values: ['x86_64'] },
      { Name: 'name', Values: ['al2023-ami-2023*'] },
    ],
  }),
);
const { Instances: launched } = await ec2.send(
  new RunInstancesCommand({
    ImageId: images[0].ImageId,
    InstanceType: INSTANCE_TYPE,
    MinCount: 1,
    MaxCount: 1,
    TagSpecifications: nameTag('instance', 'instance'),
  }),
);
const instanceId = launched[0].InstanceId;
const running = await waitForState(instanceId, 'running');
const attachedInterfaceId = running.NetworkInterfaces[0].NetworkInterfaceId;
const address = await ec2.send(
  new AllocateAddressCommand({ TagSpecifications: nameTag('elastic-ip', 'address') }),
);

await api('POST', '/s3/buckets', { name: bucketName });

async function walk({ page, log, openPage, screenshot, expectText, confirmDeletion }) {
  const openAction = async (name, dialogName = name) => {
    await page.getByRole('button', { name: 'Actions', exact: true }).click();
    await page.getByRole('menuitem', { name, exact: true }).click();
    return page.getByRole('dialog', { name: dialogName });
  };

  log('Create a network interface with an IPv6 address');
  await openPage('/ec2/network-interfaces/create');
  await page
    .getByRole('button', { name: /Subnet/ })
    .first()
    .click();
  await page.getByRole('option').filter({ hasText: subnet.SubnetId }).click();
  const ipv6Address = ipv6Block.replace('/56', 'aa');
  const addresses = page.getByRole('radiogroup', { name: 'IPv6 address' });
  await addresses.getByRole('radio', { name: 'Custom' }).check();
  await page.getByRole('textbox', { name: 'IPv6 address 1' }).fill(ipv6Address);
  await screenshot('create-ipv6-address');
  await page.getByRole('button', { name: 'Create network interface' }).last().click();
  await expectText('Successfully created network interface');
  await expectText(ipv6Address);

  log('Create a network interface with prefixes and an idle timeout');
  await openPage('/ec2/network-interfaces/create');
  await page
    .getByRole('button', { name: /Subnet/ })
    .first()
    .click();
  await page.getByRole('option').filter({ hasText: subnet.SubnetId }).click();
  await page.getByRole('button', { name: 'Advanced settings' }).click();
  const ipv4 = page.getByRole('radiogroup', { name: 'IPv4 prefix delegation' });
  await ipv4.getByRole('radio', { name: 'Custom' }).check();
  await page.getByRole('textbox', { name: 'IPv4 prefix 1' }).fill('10.83.0.64/28');
  const ipv6 = page.getByRole('radiogroup', { name: 'IPv6 prefix delegation' });
  await ipv6.getByRole('radio', { name: 'Auto-assign' }).check();
  await page.getByRole('spinbutton', { name: 'UDP timeout' }).fill('45');
  await screenshot('create-advanced-settings');
  await page.getByRole('button', { name: 'Create network interface' }).last().click();
  await expectText('Successfully created network interface');
  await expectText('10.83.0.64/28');
  await expectText('45 seconds');

  log('Add IPv6 prefixes and change an idle timeout');
  const prefixes = await openAction('Manage prefixes');
  await prefixes.getByRole('radio', { name: 'Auto-assign' }).check();
  await prefixes.getByRole('spinbutton', { name: 'Number of IPv6 prefixes' }).fill('2');
  await screenshot('manage-prefixes');
  await prefixes.getByRole('button', { name: 'Save' }).click();
  await expectText('Successfully updated the IPv6 prefixes');

  log('Unassign an IPv6 prefix');
  const assigned = await openAction('Manage prefixes');
  await assigned
    .getByRole('button', { name: /^Unassign / })
    .first()
    .click();
  await assigned.getByText('(will be unassigned)').waitFor();
  await screenshot('unassign-prefix');
  await assigned.getByRole('button', { name: 'Save' }).click();
  await assigned.waitFor({ state: 'hidden' });

  log('Assign an IPv6 address and unassign it');
  const assign = await openAction('Manage IP addresses');
  await assign.getByRole('button', { name: 'Assign new IPv6 address' }).click();
  await assign.getByRole('textbox', { name: 'New IPv6 address 1' }).fill(`${ipv6Address}1`);
  await assign.getByRole('button', { name: 'Save' }).click();
  await expectText(`${ipv6Address}1`);
  const unassign = await openAction('Manage IP addresses');
  await unassign.getByRole('button', { name: `Unassign ${ipv6Address}1` }).click();
  await screenshot('unassign-ipv6-address');
  await unassign.getByRole('button', { name: 'Save' }).click();
  await unassign.waitFor({ state: 'hidden' });
  await page.getByText(`${ipv6Address}1`).waitFor({ state: 'hidden' });

  const timeouts = await openAction('Modify idle connection tracking timeout');
  await timeouts.getByRole('spinbutton', { name: 'TCP established timeout' }).fill('600');
  await screenshot('idle-timeouts');
  await timeouts.getByRole('button', { name: 'Save' }).click();
  await expectText('600 seconds');
  await expectText('45 seconds');
  await screenshot('details');

  log('Create a flow log of the interface and delete it');
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Create flow log', exact: true }).click();
  await page.getByRole('radio', { name: 'Send to an Amazon S3 bucket' }).check();
  await page.getByRole('combobox', { name: /^S3 bucket ARN/ }).fill(`arn:aws:s3:::${bucketName}`);
  await screenshot('create-flow-log');
  await page.getByRole('button', { name: 'Create flow log', exact: true }).click();
  await page.getByRole('radio', { name: /^Select fl-/ }).check();
  await screenshot('flow-logs');
  await page.getByRole('button', { name: 'Flow log actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete flow log' }).click();
  await confirmDeletion();
  await expectText('No flow logs');

  log('Give the interface of the instance an Elastic IP address');
  await openPage(`/ec2/network-interfaces/${attachedInterfaceId}`);
  const associate = await openAction('Associate address', 'Associate Elastic IP address');
  await associate.getByRole('button', { name: /Elastic IP address/ }).click();
  await page.getByRole('option').filter({ hasText: address.PublicIp }).click();
  await screenshot('associate-address');
  await associate.getByRole('button', { name: 'Associate', exact: true }).click();
  await expectText('Successfully associated the Elastic IP address');
  await page.getByRole('link', { name: address.AllocationId }).waitFor();

  log('Choose the public hostname type and ENA Express');
  const hostname = await openAction('Modify public hostname type');
  await screenshot('public-hostname-type');
  await hostname.getByRole('button', { name: 'Modify' }).click();
  await expectText('IPv4 - IP based name');
  const express = await openAction('Manage ENA Express');
  await express.getByRole('checkbox', { name: 'Enable ENA Express', exact: true }).check();
  await screenshot('ena-express');
  await express.getByRole('button', { name: 'Save' }).click();
  await expectText('Successfully changed the ENA Express settings');

  log('Disassociate the address again');
  const disassociate = await openAction('Disassociate address', 'Disassociate Elastic IP address');
  await disassociate.getByRole('button', { name: 'Disassociate' }).click();
  await expectText('Elastic IP address disassociated successfully.');

  log('Change the ENA queues from the stopped instance');
  await ec2.send(new StopInstancesCommand({ InstanceIds: [instanceId] }));
  await waitForState(instanceId, 'stopped');
  await openPage(`/ec2/instances/${instanceId}`);
  await page
    .locator('button[aria-haspopup]')
    .filter({ hasText: /^Actions$/ })
    .first()
    .click();
  await page.getByRole('combobox', { name: 'Filter actions' }).fill('Manage ENA queues');
  await page.getByRole('menuitem', { name: /^Manage ENA queues/ }).click();
  const queues = page.getByRole('dialog', { name: 'Manage ENA queues' });
  await queues.getByText('A power of 2, up to 32 for the instance type.').waitFor();
  await queues.getByRole('button', { name: /ENA queues/ }).click();
  await page.getByRole('option', { name: '4', exact: true }).click();
  await screenshot('ena-queues');
  await queues.getByRole('button', { name: 'Save' }).click();
  await expectText('Successfully changed the number of ENA queues');
  const { NetworkInterfaces } = await ec2.send(
    new DescribeNetworkInterfacesCommand({ NetworkInterfaceIds: [attachedInterfaceId] }),
  );
  const { EnaQueueCount, EnaSrdSpecification } = NetworkInterfaces[0].Attachment;
  if (EnaQueueCount !== 4 || !EnaSrdSpecification.EnaSrdEnabled) {
    throw new Error('The emulator did not keep the ENA settings');
  }
}

async function cleanUp() {
  await ec2.send(new TerminateInstancesCommand({ InstanceIds: [instanceId] }));
  await waitForState(instanceId, 'terminated');
  await ec2.send(new ReleaseAddressCommand({ AllocationId: address.AllocationId }));
  const { NetworkInterfaces } = await ec2.send(
    new DescribeNetworkInterfacesCommand({
      Filters: [{ Name: 'subnet-id', Values: [subnet.SubnetId] }],
    }),
  );
  // A failed walk can leave the flow log, which would outlive its interface
  const { FlowLogs } = await ec2.send(
    new DescribeFlowLogsCommand({
      Filter: [
        {
          Name: 'resource-id',
          Values: NetworkInterfaces.map(({ NetworkInterfaceId }) => NetworkInterfaceId),
        },
      ],
    }),
  );
  if (FlowLogs.length > 0) {
    await ec2.send(
      new DeleteFlowLogsCommand({ FlowLogIds: FlowLogs.map(({ FlowLogId }) => FlowLogId) }),
    );
  }
  await api('POST', `/s3/buckets/${bucketName}/empty`);
  await api('DELETE', `/s3/buckets/${bucketName}`);
  for (const { NetworkInterfaceId } of NetworkInterfaces) {
    await ec2.send(new DeleteNetworkInterfaceCommand({ NetworkInterfaceId }));
  }
  await ec2.send(new DeleteSubnetCommand({ SubnetId: subnet.SubnetId }));
  await ec2.send(new DeleteVpcCommand({ VpcId: vpc.VpcId }));
}

await runSmoke({
  name: 'ec2-network-interfaces',
  warmUpPaths: [
    '/ec2/network-interfaces/create',
    `/ec2/network-interfaces/${attachedInterfaceId}`,
    `/ec2/instances/${instanceId}`,
  ],
  walk,
  cleanUp,
});
