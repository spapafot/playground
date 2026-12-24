import {
  AssociateSecurityGroupVpcCommand,
  DisassociateSecurityGroupVpcCommand,
  type EC2Client,
  type SecurityGroupVpcAssociation,
  paginateDescribeSecurityGroupVpcAssociations,
} from '@aws-sdk/client-ec2';

/** A VPC, other than the group's own, whose resources can use the security group. */
export interface VpcAssociationSummary {
  vpcId: string;
  vpcOwnerId: string | null;
  /** 'associating', 'associated', 'disassociating' or one of the failed states. */
  state: string | null;
  stateReason: string | null;
}

export function toVpcAssociationSummary(
  association: SecurityGroupVpcAssociation,
): VpcAssociationSummary {
  return {
    vpcId: association.VpcId ?? '',
    vpcOwnerId: association.VpcOwnerId ?? null,
    state: association.State ?? null,
    stateReason: association.StateReason || null,
  };
}

export function createVpcAssociationsService(getClient: () => EC2Client) {
  async function listVpcAssociations(groupId: string): Promise<VpcAssociationSummary[]> {
    const associations: VpcAssociationSummary[] = [];
    const pages = paginateDescribeSecurityGroupVpcAssociations(
      { client: getClient() },
      { Filters: [{ Name: 'group-id', Values: [groupId] }] },
    );
    for await (const page of pages) {
      associations.push(...(page.SecurityGroupVpcAssociations ?? []).map(toVpcAssociationSummary));
    }
    return associations;
  }

  async function associateVpc(
    groupId: string,
    vpcId: string,
  ): Promise<{ vpcId: string; state: string | null }> {
    const response = await getClient().send(
      new AssociateSecurityGroupVpcCommand({ GroupId: groupId, VpcId: vpcId }),
    );
    return { vpcId, state: response.State ?? null };
  }

  async function disassociateVpc(groupId: string, vpcId: string): Promise<void> {
    await getClient().send(
      new DisassociateSecurityGroupVpcCommand({ GroupId: groupId, VpcId: vpcId }),
    );
  }

  return { listVpcAssociations, associateVpc, disassociateVpc };
}
