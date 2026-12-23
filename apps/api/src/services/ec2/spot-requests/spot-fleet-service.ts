import {
  type AllocationStrategy,
  type EC2Client,
  type LaunchTemplateOverrides,
  RequestSpotFleetCommand,
  type SpotFleetLaunchSpecification,
  type SpotFleetRequestConfigData,
} from '@aws-sdk/client-ec2';
import {
  AttachRolePolicyCommand,
  DeleteRoleCommand,
  DetachRolePolicyCommand,
  GetRoleCommand,
  type IAMClient,
} from '@aws-sdk/client-iam';
import { createServiceRole, listServiceRoles } from '../../shared/service-role.js';
import type { Ec2Tag } from '../ec2-mappers.js';
import { toTagSpecifications } from '../security-groups/network-security-helpers.js';

const SPOT_FLEET_PRINCIPAL = 'spotfleet.amazonaws.com';
/** The role the AWS console makes for a first fleet, with the AWS managed policy for it. */
export const DEFAULT_FLEET_ROLE = 'aws-ec2-spot-fleet-tagging-role';
/** The emulator has this one account. */
const DEFAULT_FLEET_ROLE_ARN = `arn:aws:iam::000000000000:role/${DEFAULT_FLEET_ROLE}`;
const FLEET_ROLE_POLICY = 'arn:aws:iam::aws:policy/service-role/AmazonEC2SpotFleetTaggingRole';

export interface SpotFleetRole {
  name: string;
  arn: string;
}

/** One Spot pool: an instance type in a subnet. Without a value the launch parameters decide. */
export interface SpotPoolInput {
  instanceType?: string;
  subnetId?: string;
  /** How many units of the target capacity one instance counts for. */
  weight?: number;
}

/** Only what a fleet really uses: the emulator ignores the other launch parameters. */
export interface SpotLaunchParameters {
  imageId: string;
  keyName?: string;
  securityGroupIds: string[];
  ebsOptimized: boolean;
  detailedMonitoring: boolean;
  /** Base64. */
  userData?: string;
}

export interface CreateSpotFleetInput {
  launchTemplate?: { launchTemplateId: string; version: string };
  launchParameters?: SpotLaunchParameters;
  pools: SpotPoolInput[];
  targetCapacity: number;
  /** Replaces interrupted instances; otherwise the fleet asks for its capacity once. */
  maintain: boolean;
  allocationStrategy: AllocationStrategy;
  /** Left out: the default role, which is made when it does not exist. */
  iamFleetRole?: string;
  validUntil?: string;
  terminateOnExpiry: boolean;
  maxTotalPrice?: string;
  tags: Ec2Tag[];
}

function toOverride(pool: SpotPoolInput): LaunchTemplateOverrides {
  return {
    InstanceType: pool.instanceType as LaunchTemplateOverrides['InstanceType'],
    SubnetId: pool.subnetId,
    WeightedCapacity: pool.weight,
  };
}

function toSpecification(
  launch: SpotLaunchParameters,
  pool: SpotPoolInput,
): SpotFleetLaunchSpecification {
  return {
    ...toOverride(pool),
    ImageId: launch.imageId,
    KeyName: launch.keyName,
    SecurityGroups: launch.securityGroupIds.map((groupId) => ({ GroupId: groupId })),
    EbsOptimized: launch.ebsOptimized,
    Monitoring: { Enabled: launch.detailedMonitoring },
    UserData: launch.userData,
  };
}

function toLaunchConfig(input: CreateSpotFleetInput): Partial<SpotFleetRequestConfigData> {
  if (input.launchParameters) {
    const launch = input.launchParameters;
    return { LaunchSpecifications: input.pools.map((pool) => toSpecification(launch, pool)) };
  }
  return {
    LaunchTemplateConfigs: [
      {
        LaunchTemplateSpecification: {
          LaunchTemplateId: input.launchTemplate?.launchTemplateId,
          Version: input.launchTemplate?.version,
        },
        Overrides: input.pools.map(toOverride),
      },
    ],
  };
}

function toRequestConfig(input: CreateSpotFleetInput, roleArn: string): SpotFleetRequestConfigData {
  return {
    ...toLaunchConfig(input),
    IamFleetRole: roleArn,
    TargetCapacity: input.targetCapacity,
    Type: input.maintain ? 'maintain' : 'request',
    AllocationStrategy: input.allocationStrategy,
    ValidUntil: input.validUntil ? new Date(input.validUntil) : undefined,
    TerminateInstancesWithExpiration: input.terminateOnExpiry,
    SpotMaxTotalPrice: input.maxTotalPrice,
    TagSpecifications: toTagSpecifications('spot-fleet-request', input.tags),
  };
}

export function createSpotFleetService(getEc2: () => EC2Client, getIam: () => IAMClient) {
  async function findDefaultRole(): Promise<string | null> {
    try {
      const response = await getIam().send(new GetRoleCommand({ RoleName: DEFAULT_FLEET_ROLE }));
      return response.Role?.Arn ?? null;
    } catch (error) {
      if (error instanceof Error && error.name === 'NoSuchEntityException') return null;
      throw error;
    }
  }

  async function deleteDefaultRole(): Promise<void> {
    const role = { RoleName: DEFAULT_FLEET_ROLE };
    await getIam().send(new DetachRolePolicyCommand({ ...role, PolicyArn: FLEET_ROLE_POLICY }));
    await getIam().send(new DeleteRoleCommand(role));
  }

  async function createDefaultRole(): Promise<string> {
    const role = await createServiceRole(getIam(), {
      roleName: DEFAULT_FLEET_ROLE,
      servicePrincipal: SPOT_FLEET_PRINCIPAL,
      description: 'Lets Spot Fleet request, launch, terminate and tag instances for you.',
      policyName: '',
      statements: [],
    });
    await getIam().send(
      new AttachRolePolicyCommand({ RoleName: role.name, PolicyArn: FLEET_ROLE_POLICY }),
    );
    return role.arn;
  }

  async function requestFleet(input: CreateSpotFleetInput, roleArn: string): Promise<string> {
    const response = await getEc2().send(
      new RequestSpotFleetCommand({ SpotFleetRequestConfig: toRequestConfig(input, roleArn) }),
    );
    return response.SpotFleetRequestId ?? '';
  }

  return {
    /** The roles that Spot Fleet can assume. */
    async listFleetRoles(): Promise<SpotFleetRole[]> {
      return (await listServiceRoles(getIam()))
        .filter((role) => role.servicePrincipals.includes(SPOT_FLEET_PRINCIPAL))
        .map(({ name, arn }) => ({ name, arn }));
    },

    /** What createFleet would send, in the form that `aws ec2 request-spot-fleet` reads. */
    toRequestConfig(input: CreateSpotFleetInput): SpotFleetRequestConfigData {
      return toRequestConfig(input, input.iamFleetRole ?? DEFAULT_FLEET_ROLE_ARN);
    },

    async createFleet(input: CreateSpotFleetInput): Promise<string> {
      const existingRole = input.iamFleetRole ?? (await findDefaultRole());
      if (existingRole) return requestFleet(input, existingRole);

      const createdRole = await createDefaultRole();
      try {
        return await requestFleet(input, createdRole);
      } catch (error) {
        // A refused fleet leaves no role behind, and its own error is the one worth reading
        await deleteDefaultRole().catch(() => undefined);
        throw error;
      }
    },
  };
}
