import type { ExecutionRoleInput } from '../lambda-types';
import { NO_VPC, validateVpcSelection, type VpcSelection } from '../settings/vpc-selection';
import type {
  ComputeResourceType,
  CreateNetworkConnectorInput,
  NetworkConnectorDetail,
  NetworkProtocol,
  VpcEgressSettings,
} from './network-connectors-api';

const NAME_PATTERN = /^[a-zA-Z0-9-_]{1,64}$/;
const ROLE_ARN_PATTERN = /^arn:aws:iam::\d{12}:role\/.+$/;

/** "any" stands for a connector that serves both MicroVMs and Web Functions. */
export type ResourceTypeChoice = ComputeResourceType | 'any';

export interface ConnectorSettingsDraft {
  vpc: VpcSelection;
  networkProtocol: NetworkProtocol;
  resourceType: ResourceTypeChoice;
}

export interface ConnectorDraft extends ConnectorSettingsDraft {
  name: string;
  usesExistingRole: boolean;
  roleArn: string;
}

export interface ConnectorErrors {
  name?: string;
  vpcId?: string;
  subnetIds?: string;
  securityGroupIds?: string;
  roleArn?: string;
}

export const NEW_CONNECTOR: ConnectorDraft = {
  name: '',
  vpc: NO_VPC,
  networkProtocol: 'IPv4',
  resourceType: 'any',
  usesExistingRole: false,
  roleArn: '',
};

export function toSettingsDraft(connector: NetworkConnectorDetail): ConnectorSettingsDraft {
  return {
    vpc: {
      vpcId: connector.vpcId ?? '',
      subnetIds: connector.subnetIds,
      securityGroupIds: connector.securityGroupIds,
    },
    networkProtocol: connector.networkProtocol ?? 'IPv4',
    resourceType: connector.computeResourceType ?? 'any',
  };
}

export function validateSettings(draft: ConnectorSettingsDraft): ConnectorErrors {
  return {
    vpcId: draft.vpc.vpcId ? undefined : 'Choose a VPC.',
    ...validateVpcSelection(draft.vpc),
  };
}

export function validateConnector(draft: ConnectorDraft): ConnectorErrors {
  return {
    ...validateSettings(draft),
    name: NAME_PATTERN.test(draft.name)
      ? undefined
      : 'Enter up to 64 letters, numbers, hyphens and underscores.',
    roleArn:
      draft.usesExistingRole && !ROLE_ARN_PATTERN.test(draft.roleArn)
        ? 'Choose a role.'
        : undefined,
  };
}

export function hasErrors(errors: ConnectorErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

export function toSettings(draft: ConnectorSettingsDraft): VpcEgressSettings {
  return {
    subnetIds: draft.vpc.subnetIds,
    securityGroupIds: draft.vpc.securityGroupIds,
    networkProtocol: draft.networkProtocol,
    computeResourceType: draft.resourceType === 'any' ? null : draft.resourceType,
  };
}

export function toCreateInput(draft: ConnectorDraft): CreateNetworkConnectorInput {
  const operatorRole: ExecutionRoleInput = draft.usesExistingRole
    ? { type: 'existing', roleArn: draft.roleArn }
    : { type: 'create' };
  return { name: draft.name, operatorRole, ...toSettings(draft) };
}
