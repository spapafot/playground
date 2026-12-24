// Browser smoke test for security groups that reach across VPCs: finds and deletes a rule that
// went stale when its peering connection was deleted, then associates the group with another VPC,
// uses it there for a network interface and disassociates it again. Needs the API, the web dev server and the
// emulator running. It makes two VPCs and their security groups with the SDK and removes them.
// Usage: node scripts/smoke/ec2-security-group-vpcs.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_ENDPOINT and EMULATOR_DIR (default ~/.aws/emulator).
import {
  AcceptVpcPeeringConnectionCommand,
  AuthorizeSecurityGroupIngressCommand,
  CreateSecurityGroupCommand,
  CreateSubnetCommand,
  CreateVpcCommand,
  CreateVpcPeeringConnectionCommand,
  DeleteNetworkInterfaceCommand,
  DeleteSecurityGroupCommand,
  DeleteSubnetCommand,
  DeleteVpcCommand,
  DeleteVpcPeeringConnectionCommand,
  DescribeNetworkInterfacesCommand,
} from '@aws-sdk/client-ec2';

import { createEmulatorEc2Client } from './lib/emulator-ec2-client.mjs';
import { runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const ec2 = createEmulatorEc2Client();
const prefix = `lc-ec2-sg-vpcs-${uniqueSuffix()}`;
const createdVpcIds = [];
const createdGroupIds = [];

async function createVpc(cidrBlock, name) {
  const { Vpc } = await ec2.send(
    new CreateVpcCommand({
      CidrBlock: cidrBlock,
      TagSpecifications: [
        { ResourceType: 'vpc', Tags: [{ Key: 'Name', Value: `${prefix}-${name}` }] },
      ],
    }),
  );
  createdVpcIds.push(Vpc.VpcId);
  return Vpc.VpcId;
}

async function createGroup(vpcId, name) {
  const { GroupId } = await ec2.send(
    new CreateSecurityGroupCommand({
      GroupName: `${prefix}-${name}`,
      Description: 'Playground smoke test',
      VpcId: vpcId,
    }),
  );
  createdGroupIds.push(GroupId);
  return GroupId;
}

/** A rule for SSH from a group of the peer VPC, and then no peering connection any more. */
async function createStaleRule(vpcId, peerVpcId, groupId, peerGroupId) {
  const { VpcPeeringConnection: connection } = await ec2.send(
    new CreateVpcPeeringConnectionCommand({ VpcId: vpcId, PeerVpcId: peerVpcId }),
  );
  const connectionId = connection.VpcPeeringConnectionId;
  await ec2.send(new AcceptVpcPeeringConnectionCommand({ VpcPeeringConnectionId: connectionId }));
  await ec2.send(
    new AuthorizeSecurityGroupIngressCommand({
      GroupId: groupId,
      IpPermissions: [
        {
          IpProtocol: 'tcp',
          FromPort: 22,
          ToPort: 22,
          UserIdGroupPairs: [{ GroupId: peerGroupId, VpcPeeringConnectionId: connectionId }],
        },
      ],
    }),
  );
  await ec2.send(new DeleteVpcPeeringConnectionCommand({ VpcPeeringConnectionId: connectionId }));
}

const vpcId = await createVpc('10.81.0.0/16', 'main');
const peerVpcId = await createVpc('10.82.0.0/16', 'peer');
const groupId = await createGroup(vpcId, 'web');
const peerGroupId = await createGroup(peerVpcId, 'peer');
await createStaleRule(vpcId, peerVpcId, groupId, peerGroupId);
const { Subnet: peerSubnet } = await ec2.send(
  new CreateSubnetCommand({ VpcId: peerVpcId, CidrBlock: '10.82.0.0/24' }),
);
const peerSubnetId = peerSubnet.SubnetId;

async function deletePeerInterfaces() {
  const { NetworkInterfaces = [] } = await ec2.send(
    new DescribeNetworkInterfacesCommand({
      Filters: [{ Name: 'subnet-id', Values: [peerSubnetId] }],
    }),
  );
  for (const { NetworkInterfaceId } of NetworkInterfaces) {
    await ec2.send(new DeleteNetworkInterfaceCommand({ NetworkInterfaceId }));
  }
}

async function walk({ page, log, openPage, screenshot, expectText }) {
  log('Delete a stale rule');
  await openPage(`/ec2/security-groups/${groupId}`);
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Manage stale rules' }).click();
  await page.getByRole('heading', { level: 1, name: /Manage stale rules/ }).waitFor();
  await page.getByRole('row', { name: new RegExp(peerGroupId) }).waitFor();
  await screenshot('stale-rules');
  await page.getByRole('checkbox', { name: 'Select all stale rules' }).check();
  await page.getByRole('button', { name: 'Delete stale rules' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete stale rule?' });
  await dialog.getByText(peerGroupId).waitFor();
  await screenshot('delete-stale-rule');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectText('Successfully deleted 1 stale rule');
  await expectText('The security groups of this VPC have no stale rules.');

  log('Associate the group with the other VPC');
  const openAssociations = async () => {
    await openPage(`/ec2/security-groups/${groupId}`);
    await page.getByRole('tab', { name: 'VPC associations' }).click();
  };
  await openAssociations();
  await expectText('No VPC associations');
  await page.getByRole('button', { name: 'Associate VPC', exact: true }).click();
  const associateDialog = page.getByRole('dialog', { name: 'Associate VPC' });
  await associateDialog.getByRole('button', { name: /VPC ID/ }).click();
  await page.getByRole('option').filter({ hasText: peerVpcId }).click();
  await screenshot('associate-vpc');
  await associateDialog.getByRole('button', { name: 'Associate VPC', exact: true }).click();
  await expectText(`Started associating ${peerVpcId}`);
  await page.getByText('Associated', { exact: true }).waitFor();
  await screenshot('vpc-associations');

  log('Use the group for a network interface in the other VPC');
  await openPage('/ec2/network-interfaces/create');
  await page
    .getByRole('button', { name: /Subnet/ })
    .first()
    .click();
  await page.getByRole('option').filter({ hasText: peerSubnetId }).click();
  await page.getByRole('checkbox', { name: `${prefix}-web` }).check();
  await screenshot('network-interface-with-associated-group');
  await page.getByRole('button', { name: 'Create network interface' }).last().click();
  await expectText('Successfully created network interface');
  await openPage(`/ec2/security-groups/${groupId}`);
  await page.getByRole('tab', { name: 'Related resources' }).click();
  await page.getByRole('link', { name: /^eni-/ }).waitFor();
  await screenshot('related-resources');

  log('Disassociate the VPC');
  await deletePeerInterfaces();
  await openAssociations();
  await page.getByRole('button', { name: 'Disassociate VPC' }).click();
  const disassociateDialog = page.getByRole('dialog', { name: 'Disassociate VPC' });
  await disassociateDialog.getByText(peerVpcId).first().waitFor();
  await disassociateDialog.getByRole('button', { name: 'Disassociate VPC' }).click();
  await expectText(`Started disassociating ${peerVpcId}`);
  await expectText('No VPC associations');
}

async function cleanUp() {
  await deletePeerInterfaces();
  for (const id of createdGroupIds) await ec2.send(new DeleteSecurityGroupCommand({ GroupId: id }));
  await ec2.send(new DeleteSubnetCommand({ SubnetId: peerSubnetId }));
  for (const id of createdVpcIds) await ec2.send(new DeleteVpcCommand({ VpcId: id }));
}

await runSmoke({
  name: 'ec2-security-group-vpcs',
  warmUpPaths: [
    `/ec2/security-groups/${groupId}`,
    '/ec2/security-groups/stale-rules',
    '/ec2/network-interfaces/create',
  ],
  walk,
  cleanUp,
});
