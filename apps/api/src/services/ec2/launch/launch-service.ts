import {
  type AuthorizeSecurityGroupIngressRequest,
  CreateTagsCommand,
  type CreateSecurityGroupRequest,
  DescribeLaunchTemplateVersionsCommand,
  type EC2Client,
  type Instance,
  type RunInstancesRequest,
  RunInstancesCommand,
  type Subnet,
  type Tag,
  paginateDescribeInstanceTypeOfferings,
  paginateDescribeInstances,
  paginateDescribeSubnets,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, toTags } from '../ec2-mappers.js';
import {
  type LaunchSettingsInput,
  type LaunchTagResourceType,
  toRunInstancesFields,
} from '../launch-templates/launch-settings.js';
import { ec2Error } from '../security-groups/network-security-helpers.js';
import {
  NEW_SECURITY_GROUP_PLACEHOLDER,
  authorizeWizardRules,
  createWizardSecurityGroup,
  rollBackSecurityGroup,
  toAuthorizeIngressRequest,
  toCreateSecurityGroupRequest,
  type WizardSecurityGroupInput,
} from './launch-security-group.js';

const HTTP_BAD_REQUEST = 400;
const DRY_RUN_PASSED = 'DryRunOperation';
/** The root volume shows about 550 ms after RunInstances; 10 s leaves a wide margin. */
const DEFAULT_WAIT_TIMEOUT_MS = 10_000;
const DEFAULT_POLL_INTERVAL_MS = 250;
/** Volume and interface tags: the emulator drops them from RunInstances, so they are applied after. */
const LATER_TAGGED_TYPES: readonly LaunchTagResourceType[] = ['volume', 'network-interface'];

export interface LaunchInput {
  count: number;
  settings: LaunchSettingsInput;
  /** Launch from this template version; settings then hold only the overrides. */
  launchTemplate?: { launchTemplateId: string; version: string };
  /** "No preference": a default subnet of this VPC in a zone that offers the type. */
  pickSubnet?: { vpcId: string; instanceType?: string };
  createSecurityGroup?: WizardSecurityGroupInput;
}

export type LaunchStepName =
  | 'Initializing requests'
  | 'Creating security groups'
  | 'Creating security group rules'
  | 'Launch initiation'
  | 'Tagging volumes and network interfaces';

export interface LaunchStep {
  name: LaunchStepName;
  status: 'succeeded' | 'skipped' | 'failed';
  /** Why a step failed, for the launch log. */
  message: string | null;
}

export interface LaunchResult {
  instanceIds: string[];
  /** The launch-wizard group created for this launch, or null. */
  securityGroupId: string | null;
  steps: LaunchStep[];
}

/** The requests a launch would send, for "Preview code". */
export interface LaunchPreview {
  createSecurityGroup: CreateSecurityGroupRequest | null;
  authorizeSecurityGroupIngress: AuthorizeSecurityGroupIngressRequest | null;
  runInstances: RunInstancesRequest;
}

export interface LaunchServiceOptions {
  waitTimeoutMs?: number;
  pollIntervalMs?: number;
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function step(name: LaunchStepName, status: LaunchStep['status'], message?: string): LaunchStep {
  return { name, status, message: message ?? null };
}

function isDryRunPass(error: unknown): boolean {
  return error instanceof Error && error.name === DRY_RUN_PASSED;
}

/** Adds a group to the request, on network interface 0 when the request uses one. */
function withSecurityGroup(request: RunInstancesRequest, groupId: string): RunInstancesRequest {
  const [primary, ...others] = request.NetworkInterfaces ?? [];
  if (primary) {
    return {
      ...request,
      NetworkInterfaces: [{ ...primary, Groups: [...(primary.Groups ?? []), groupId] }, ...others],
    };
  }
  return { ...request, SecurityGroupIds: [...(request.SecurityGroupIds ?? []), groupId] };
}

/** Merges tags by resource type; a later list wins for a repeated key. */
function mergeTags(
  ...sources: Array<ReadonlyArray<{ resourceType: string; tags: readonly Ec2Tag[] }>>
): Map<string, Map<string, string>> {
  const merged = new Map<string, Map<string, string>>();
  for (const source of sources) {
    for (const specification of source) {
      const tags = merged.get(specification.resourceType) ?? new Map<string, string>();
      for (const tag of specification.tags) tags.set(tag.key, tag.value);
      merged.set(specification.resourceType, tags);
    }
  }
  return merged;
}

function toTagList(tags: Map<string, string> | undefined): Tag[] {
  return [...(tags ?? new Map<string, string>()).entries()].map(([Key, Value]) => ({ Key, Value }));
}

export function createLaunchService(
  getClient: () => EC2Client,
  options: LaunchServiceOptions = {},
) {
  const waitTimeoutMs = options.waitTimeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS;
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;

  async function offeredZones(instanceType: string): Promise<Set<string>> {
    const zones = new Set<string>();
    const pages = paginateDescribeInstanceTypeOfferings(
      { client: getClient() },
      {
        LocationType: 'availability-zone',
        Filters: [{ Name: 'instance-type', Values: [instanceType] }],
      },
    );
    for await (const page of pages) {
      for (const offering of page.InstanceTypeOfferings ?? []) {
        if (offering.Location) zones.add(offering.Location);
      }
    }
    return zones;
  }

  async function subnetsOf(vpcId: string): Promise<Subnet[]> {
    const subnets: Subnet[] = [];
    const pages = paginateDescribeSubnets(
      { client: getClient() },
      { Filters: [{ Name: 'vpc-id', Values: [vpcId] }] },
    );
    for await (const page of pages) subnets.push(...(page.Subnets ?? []));
    return subnets;
  }

  /**
   * The console's "No preference (Default subnet in any availability zone)". The emulator would
   * take the us-east-1a subnet, which fails for a type that zone does not offer.
   */
  async function pickSubnet(vpcId: string, instanceType: string | undefined): Promise<string> {
    const subnets = await subnetsOf(vpcId);
    const defaults = subnets.filter((subnet) => subnet.DefaultForAz);
    const candidates = (defaults.length > 0 ? defaults : subnets).sort((a, b) =>
      (a.AvailabilityZone ?? '').localeCompare(b.AvailabilityZone ?? ''),
    );
    const zones = instanceType ? await offeredZones(instanceType) : null;
    const subnet = candidates.find(
      (candidate) => !zones || zones.has(candidate.AvailabilityZone ?? ''),
    );
    if (!subnet?.SubnetId) {
      throw ec2Error(
        'Unsupported',
        instanceType
          ? `The instance type ${instanceType} is not offered in any Availability Zone of ${vpcId}.`
          : `The VPC ${vpcId} has no subnet.`,
        HTTP_BAD_REQUEST,
      );
    }
    return subnet.SubnetId;
  }

  async function buildRequest(input: LaunchInput): Promise<RunInstancesRequest> {
    const settings = input.pickSubnet
      ? {
          ...input.settings,
          subnetId: await pickSubnet(
            input.pickSubnet.vpcId,
            input.settings.instanceType ?? input.pickSubnet.instanceType,
          ),
        }
      : input.settings;
    return {
      MinCount: input.count,
      MaxCount: input.count,
      LaunchTemplate: input.launchTemplate
        ? {
            LaunchTemplateId: input.launchTemplate.launchTemplateId,
            Version: input.launchTemplate.version,
          }
        : undefined,
      ...toRunInstancesFields(settings),
    };
  }

  /** A DryRun call checks the request (the instance type's zones, mainly) before anything exists. */
  async function dryRun(request: RunInstancesRequest): Promise<void> {
    try {
      await getClient().send(new RunInstancesCommand({ ...request, DryRun: true }));
    } catch (error) {
      if (!isDryRunPass(error)) throw error;
    }
  }

  async function templateTagSpecifications(
    launchTemplate: LaunchInput['launchTemplate'],
  ): Promise<Array<{ resourceType: string; tags: Ec2Tag[] }>> {
    if (!launchTemplate) return [];
    const response = await getClient().send(
      new DescribeLaunchTemplateVersionsCommand({
        LaunchTemplateId: launchTemplate.launchTemplateId,
        Versions: [launchTemplate.version],
      }),
    );
    const specifications =
      response.LaunchTemplateVersions?.[0]?.LaunchTemplateData?.TagSpecifications;
    return (specifications ?? []).map((specification) => ({
      resourceType: specification.ResourceType ?? '',
      tags: toTags(specification.Tags),
    }));
  }

  async function describeInstances(instanceIds: readonly string[]): Promise<Instance[]> {
    const instances: Instance[] = [];
    const pages = paginateDescribeInstances(
      { client: getClient() },
      { Filters: [{ Name: 'instance-id', Values: [...instanceIds] }] },
    );
    for await (const page of pages) {
      instances.push(
        ...(page.Reservations ?? []).flatMap((reservation) => reservation.Instances ?? []),
      );
    }
    return instances;
  }

  /** RunInstances answers before the root volumes exist; they show on a later read. */
  async function waitForVolumeIds(instanceIds: readonly string[]): Promise<string[]> {
    const deadline = Date.now() + waitTimeoutMs;
    for (;;) {
      const instances = await describeInstances(instanceIds);
      const volumeIds = instances.flatMap((instance) =>
        (instance.BlockDeviceMappings ?? []).flatMap((mapping) =>
          mapping.Ebs?.VolumeId ? [mapping.Ebs.VolumeId] : [],
        ),
      );
      const everyInstanceHasOne = instances.every((instance) =>
        (instance.BlockDeviceMappings ?? []).some((mapping) => mapping.Ebs?.VolumeId),
      );
      if ((everyInstanceHasOne && instances.length > 0) || Date.now() >= deadline) return volumeIds;
      await sleep(pollIntervalMs);
    }
  }

  /** CreateTags for the volume and interface tags the emulator dropped from RunInstances. */
  async function tagVolumesAndInterfaces(
    input: LaunchInput,
    instances: readonly Instance[],
  ): Promise<LaunchStep> {
    const name = 'Tagging volumes and network interfaces';
    const tags = mergeTags(
      await templateTagSpecifications(input.launchTemplate),
      input.settings.tagSpecifications ?? [],
    );
    const volumeTags = toTagList(tags.get('volume'));
    const interfaceTags = toTagList(tags.get('network-interface'));
    if (!LATER_TAGGED_TYPES.some((type) => (tags.get(type)?.size ?? 0) > 0)) {
      return step(name, 'skipped');
    }
    const client = getClient();
    const interfaceIds = instances.flatMap((instance) =>
      (instance.NetworkInterfaces ?? []).flatMap((item) =>
        item.NetworkInterfaceId ? [item.NetworkInterfaceId] : [],
      ),
    );
    if (interfaceTags.length > 0 && interfaceIds.length > 0) {
      await client.send(new CreateTagsCommand({ Resources: interfaceIds, Tags: interfaceTags }));
    }
    if (volumeTags.length > 0) {
      const instanceIds = instances.map((instance) => instance.InstanceId ?? '');
      const volumeIds = await waitForVolumeIds(instanceIds);
      if (volumeIds.length === 0) {
        return step(name, 'failed', 'The root volumes did not appear in time to be tagged.');
      }
      await client.send(new CreateTagsCommand({ Resources: volumeIds, Tags: volumeTags }));
    }
    return step(name, 'succeeded');
  }

  return {
    async previewLaunch(input: LaunchInput): Promise<LaunchPreview> {
      const request = await buildRequest(input);
      const group = input.createSecurityGroup;
      return {
        createSecurityGroup: group ? toCreateSecurityGroupRequest(group) : null,
        authorizeSecurityGroupIngress: group
          ? toAuthorizeIngressRequest(group, NEW_SECURITY_GROUP_PLACEHOLDER)
          : null,
        runInstances: group ? withSecurityGroup(request, NEW_SECURITY_GROUP_PLACEHOLDER) : request,
      };
    },

    async launchInstances(input: LaunchInput): Promise<LaunchResult> {
      const client = getClient();
      const request = await buildRequest(input);
      await dryRun(request);
      const steps: LaunchStep[] = [step('Initializing requests', 'succeeded')];

      const group = input.createSecurityGroup;
      let groupId: string | null = null;
      try {
        if (group) {
          groupId = await createWizardSecurityGroup(client, group);
          steps.push(step('Creating security groups', 'succeeded'));
          const authorized = await authorizeWizardRules(client, group, groupId);
          steps.push(step('Creating security group rules', authorized ? 'succeeded' : 'skipped'));
        } else {
          steps.push(step('Creating security groups', 'skipped'));
          steps.push(step('Creating security group rules', 'skipped'));
        }
        const response = await client.send(
          new RunInstancesCommand(groupId ? withSecurityGroup(request, groupId) : request),
        );
        const instances = response.Instances ?? [];
        steps.push(step('Launch initiation', 'succeeded'));
        steps.push(await tagVolumesAndInterfaces(input, instances).catch(taggingFailed));
        return {
          instanceIds: instances.map((instance) => instance.InstanceId ?? ''),
          securityGroupId: groupId,
          steps,
        };
      } catch (error) {
        if (groupId) await rollBackSecurityGroup(client, groupId);
        throw error;
      }
    },
  };
}

/**
 * The instances are running by now, so a tagging error must not fail the launch or roll back
 * the security group they use; the launch log reports it instead.
 */
function taggingFailed(error: unknown): LaunchStep {
  return step(
    'Tagging volumes and network interfaces',
    'failed',
    error instanceof Error ? error.message : String(error),
  );
}

export type LaunchService = ReturnType<typeof createLaunchService>;
