export interface RestVpcLink {
  id: string;
  name: string;
  description: string | null;
  /** The network load balancer the link reaches. */
  targetArns: string[];
  status: string | null;
  statusMessage: string | null;
}

export interface HttpVpcLink {
  id: string;
  name: string;
  subnetIds: string[];
  securityGroupIds: string[];
  status: string | null;
  statusMessage: string | null;
  createdDate: string | null;
}

export interface VpcLinkNetwork {
  loadBalancers: { arn: string; name: string; type: string; scheme: string | null }[];
  subnets: { id: string; vpcId: string; availabilityZone: string | null; name: string | null }[];
  securityGroups: { id: string; vpcId: string | null; name: string }[];
}

export interface CreateRestVpcLinkInput {
  name: string;
  description: string;
  targetArns: string[];
  tags: Record<string, string>;
}

export interface CreateHttpVpcLinkInput {
  name: string;
  subnetIds: string[];
  securityGroupIds: string[];
  tags: Record<string, string>;
}

/** Only the fields that change. An HTTP link has no description. */
export interface VpcLinkChanges {
  name?: string;
  description?: string;
}

export type VpcLinkKind = 'rest' | 'http';
