import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import type { ListEdit } from '../components/list-edit';
import { createResourceApi } from '../resource-api';

export const VPC_RESOURCE_TYPE = 'vpc';
export const VPN_RESOURCE_TYPE = 'vpn';

export type AttachmentOption =
  'dnsSupport' | 'securityGroupReferencing' | 'ipv6Support' | 'applianceModeSupport';
export type AttachmentOptions = Record<AttachmentOption, boolean>;

export interface VpcAttachmentSettings extends AttachmentOptions {
  /** One per Availability Zone. */
  subnetIds: string[];
}

/** The settings to change. The API keeps the ones that are left out. */
export interface UpdateVpcAttachmentInput extends Partial<AttachmentOptions> {
  subnetIds?: ListEdit;
}

/** Mirrors TransitGatewayAttachmentSummary of /api/vpc/transit-gateway-attachments. */
export interface TransitGatewayAttachmentSummary {
  attachmentId: string;
  name: string | null;
  state: string | null;
  transitGatewayId: string | null;
  resourceType: string | null;
  resourceId: string | null;
  associationRouteTableId: string | null;
  associationState: string | null;
  creationTime: string | null;
  tags: Ec2Tag[];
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

const summaries = createResourceApi<TransitGatewayAttachmentSummary, CreateVpcAttachmentInput>({
  segment: 'transit-gateway-attachments',
  singular: 'transitGatewayAttachment',
  plural: 'transitGatewayAttachments',
});

const { pathOf } = summaries;

export const attachmentsApi = {
  ...summaries,
  getDetail: async (id: string): Promise<TransitGatewayAttachmentDetail> =>
    (await request<{ transitGatewayAttachment: TransitGatewayAttachmentDetail }>(pathOf(id)))
      .transitGatewayAttachment,
  update: (id: string, input: UpdateVpcAttachmentInput): Promise<void> =>
    request<void>(pathOf(id), { method: 'PATCH', body: input }),
};
