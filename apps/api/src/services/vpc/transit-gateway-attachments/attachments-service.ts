import {
  CreateTransitGatewayVpcAttachmentCommand,
  DeleteTransitGatewayVpcAttachmentCommand,
  DescribeTransitGatewayAttachmentsCommand,
  DescribeTransitGatewayVpcAttachmentsCommand,
  type EC2Client,
  ModifyTransitGatewayVpcAttachmentCommand,
  paginateDescribeTransitGatewayAttachments,
  type TransitGatewayAttachment,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toIsoTime, toTags } from '../../ec2/ec2-mappers.js';
import { editedList, type ListEdit, pendingEdit } from '../list-edits.js';
import { isSupported, toSupportChange } from '../transit-gateways/support-values.js';
import { invalidInputError, notFoundError, VpcRequestError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';

export const VPC_RESOURCE_TYPE = 'vpc';

export interface TransitGatewayAttachmentSummary {
  attachmentId: string;
  name: string | null;
  state: string | null;
  transitGatewayId: string | null;
  /** "vpc" for the attachments Playground makes. */
  resourceType: string | null;
  resourceId: string | null;
  associationRouteTableId: string | null;
  associationState: string | null;
  creationTime: string | null;
  tags: Ec2Tag[];
}

/** What a VPC attachment can change after its creation. */
export interface VpcAttachmentSettings {
  /** One per Availability Zone. */
  subnetIds: string[];
  dnsSupport: boolean;
  securityGroupReferencing: boolean;
  ipv6Support: boolean;
  applianceModeSupport: boolean;
}

export interface TransitGatewayAttachmentDetail extends TransitGatewayAttachmentSummary {
  /** Null for an attachment of another resource type. */
  vpcSettings: VpcAttachmentSettings | null;
}

export interface CreateVpcAttachmentInput extends VpcAttachmentSettings {
  name?: string;
  transitGatewayId: string;
  vpcId: string;
  tags: Ec2Tag[];
}

function toSummary(attachment: TransitGatewayAttachment): TransitGatewayAttachmentSummary {
  return {
    attachmentId: attachment.TransitGatewayAttachmentId ?? '',
    name: nameFromTags(attachment.Tags),
    state: attachment.State ?? null,
    transitGatewayId: attachment.TransitGatewayId ?? null,
    resourceType: attachment.ResourceType ?? null,
    resourceId: attachment.ResourceId ?? null,
    associationRouteTableId: attachment.Association?.TransitGatewayRouteTableId ?? null,
    associationState: attachment.Association?.State ?? null,
    creationTime: toIsoTime(attachment.CreationTime),
    tags: toTags(attachment.Tags),
  };
}

function toOptionValues(settings: Partial<Omit<VpcAttachmentSettings, 'subnetIds'>>) {
  return {
    DnsSupport: toSupportChange(settings.dnsSupport),
    SecurityGroupReferencingSupport: toSupportChange(settings.securityGroupReferencing),
    Ipv6Support: toSupportChange(settings.ipv6Support),
    ApplianceModeSupport: toSupportChange(settings.applianceModeSupport),
  };
}

/** Deleted attachments stay listed for a while. */
export async function listTransitGatewayAttachments(
  client: EC2Client,
): Promise<TransitGatewayAttachmentSummary[]> {
  const attachments = await collect(
    paginateDescribeTransitGatewayAttachments({ client }, {}),
    (page) => page.TransitGatewayAttachments,
  );
  return attachments.map(toSummary);
}

async function getAttachment(
  client: EC2Client,
  attachmentId: string,
): Promise<TransitGatewayAttachmentSummary> {
  const output = await client.send(
    new DescribeTransitGatewayAttachmentsCommand({ TransitGatewayAttachmentIds: [attachmentId] }),
  );
  const attachment = output.TransitGatewayAttachments?.[0];
  if (!attachment) {
    throw notFoundError(
      'InvalidTransitGatewayAttachmentID.NotFound',
      'transit gateway attachment',
      attachmentId,
    );
  }
  return toSummary(attachment);
}

async function readVpcSettings(
  client: EC2Client,
  attachmentId: string,
): Promise<VpcAttachmentSettings | null> {
  const output = await client.send(
    new DescribeTransitGatewayVpcAttachmentsCommand({
      TransitGatewayAttachmentIds: [attachmentId],
    }),
  );
  const attachment = output.TransitGatewayVpcAttachments?.[0];
  if (!attachment) return null;
  return {
    subnetIds: attachment.SubnetIds ?? [],
    dnsSupport: isSupported(attachment.Options?.DnsSupport),
    securityGroupReferencing: isSupported(attachment.Options?.SecurityGroupReferencingSupport),
    ipv6Support: isSupported(attachment.Options?.Ipv6Support),
    applianceModeSupport: isSupported(attachment.Options?.ApplianceModeSupport),
  };
}

export async function getTransitGatewayAttachment(
  client: EC2Client,
  attachmentId: string,
): Promise<TransitGatewayAttachmentDetail> {
  const attachment = await getAttachment(client, attachmentId);
  return {
    ...attachment,
    vpcSettings:
      attachment.resourceType === VPC_RESOURCE_TYPE
        ? await readVpcSettings(client, attachmentId)
        : null,
  };
}

/** Peering and Connect attachments made outside Playground have operations of their own. */
async function getVpcAttachmentSettings(
  client: EC2Client,
  attachmentId: string,
): Promise<VpcAttachmentSettings> {
  const { vpcSettings } = await getTransitGatewayAttachment(client, attachmentId);
  if (!vpcSettings) {
    throw new VpcRequestError(
      'OperationNotPermitted',
      'Playground changes and deletes VPC attachments only.',
    );
  }
  return vpcSettings;
}

export async function createVpcAttachment(
  client: EC2Client,
  input: CreateVpcAttachmentInput,
): Promise<TransitGatewayAttachmentDetail> {
  const output = await client.send(
    new CreateTransitGatewayVpcAttachmentCommand({
      TransitGatewayId: input.transitGatewayId,
      VpcId: input.vpcId,
      SubnetIds: input.subnetIds,
      Options: toOptionValues(input),
      TagSpecifications: nameTagSpecifications(
        'transit-gateway-attachment',
        input.name,
        input.tags,
      ),
    }),
  );
  const attachmentId = output.TransitGatewayVpcAttachment?.TransitGatewayAttachmentId;
  if (!attachmentId) throw new Error('CreateTransitGatewayVpcAttachment returned no attachment.');
  return getTransitGatewayAttachment(client, attachmentId);
}

/** The settings to change. EC2 keeps the ones that are left out. */
export interface UpdateVpcAttachmentInput extends Partial<
  Omit<VpcAttachmentSettings, 'subnetIds'>
> {
  subnetIds?: ListEdit;
}

export async function updateVpcAttachment(
  client: EC2Client,
  attachmentId: string,
  { subnetIds, ...options }: UpdateVpcAttachmentInput,
): Promise<void> {
  const current = await getVpcAttachmentSettings(client, attachmentId);
  if (editedList(current.subnetIds, subnetIds).length === 0) {
    throw invalidInputError('An attachment needs at least one subnet.');
  }
  const subnets = pendingEdit(current.subnetIds, subnetIds);
  // Another user made the same change already; EC2 refuses a request without one
  if (!subnets.add && !subnets.remove && Object.keys(options).length === 0) return;
  await client.send(
    new ModifyTransitGatewayVpcAttachmentCommand({
      TransitGatewayAttachmentId: attachmentId,
      AddSubnetIds: subnets.add,
      RemoveSubnetIds: subnets.remove,
      Options: toOptionValues(options),
    }),
  );
}

export async function deleteVpcAttachment(client: EC2Client, attachmentId: string): Promise<void> {
  await getVpcAttachmentSettings(client, attachmentId);
  await client.send(
    new DeleteTransitGatewayVpcAttachmentCommand({ TransitGatewayAttachmentId: attachmentId }),
  );
}
