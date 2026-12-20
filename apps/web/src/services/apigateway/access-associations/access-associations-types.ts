export interface AccessAssociation {
  arn: string;
  domainNameArn: string;
  /** The private domain name's key (name+ID), or null when the ARN has another shape. */
  domainKey: string | null;
  sourceType: string;
  source: string;
}

export interface ExecuteApiEndpoint {
  id: string;
  vpcId: string | null;
  state: string | null;
}

export interface CreateAccessAssociationInput {
  domainNameArn: string;
  vpcEndpointId: string;
}
