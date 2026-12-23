import type { SubnetChoice } from '../endpoints/endpoint-form';
import type { OptionItem } from '../components/OptionCheckboxes';
import type { AttachmentOption, AttachmentOptions, VpcAttachmentSettings } from './attachments-api';

export const ATTACHMENT_OPTIONS: ReadonlyArray<OptionItem<AttachmentOption>> = [
  {
    key: 'dnsSupport',
    label: 'DNS support',
    description:
      'Resolve the public DNS host names of instances in other attached VPCs to private addresses.',
  },
  {
    key: 'securityGroupReferencing',
    label: 'Security Group Referencing support',
    description: 'Inbound rules can name a security group of another attached VPC.',
  },
  {
    key: 'ipv6Support',
    label: 'IPv6 support',
    description: 'Send IPv6 traffic through the attachment. The VPC needs an IPv6 CIDR block.',
  },
  {
    key: 'applianceModeSupport',
    label: 'Appliance Mode support',
    description: 'Keep both directions of a flow in the same Availability Zone.',
  },
];

export interface VpcAttachmentDraft {
  options: AttachmentOptions;
  subnets: readonly SubnetChoice[];
}

export const NEW_VPC_ATTACHMENT: VpcAttachmentDraft = {
  options: {
    dnsSupport: true,
    securityGroupReferencing: false,
    ipv6Support: false,
    applianceModeSupport: false,
  },
  subnets: [],
};

export function toVpcAttachmentDraft({
  subnetIds,
  ...options
}: VpcAttachmentSettings): VpcAttachmentDraft {
  return { options, subnets: subnetIds.map((subnetId) => ({ subnetId, ipv4Address: '' })) };
}

/** Null without a subnet, which every attachment needs. */
export function toVpcAttachmentSettings(draft: VpcAttachmentDraft): VpcAttachmentSettings | null {
  if (draft.subnets.length === 0) return null;
  return { ...draft.options, subnetIds: draft.subnets.map(({ subnetId }) => subnetId) };
}
