// Browser smoke test for security groups that reach across VPCs: finds and deletes a rule that
// went stale when its peering connection was deleted. Needs the API, the web dev server and the
// emulator running. It makes two VPCs and their security groups with the SDK and removes them.
// Usage: node scripts/smoke/ec2-security-group-vpcs.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api), EMULATOR_ENDPOINT and EMULATOR_DIR (default ~/.aws/emulator).
import {
  AcceptVpcPeeringConnectionCommand,
  AuthorizeSecurityGroupIngressCommand,
  CreateSecurityGroupCommand,
  CreateVpcCommand,
  CreateVpcPeeringConnectionCommand,
  DeleteSecurityGroupCommand,
  DeleteVpcCommand,
  DeleteVpcPeeringConnectionCommand,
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
}

async function cleanUp() {
  for (const id of createdGroupIds) await ec2.send(new DeleteSecurityGroupCommand({ GroupId: id }));
  for (const id of createdVpcIds) await ec2.send(new DeleteVpcCommand({ VpcId: id }));
}

await runSmoke({
  name: 'ec2-security-group-vpcs',
  warmUpPaths: [`/ec2/security-groups/${groupId}`, '/ec2/security-groups/stale-rules'],
  walk,
  cleanUp,
});
