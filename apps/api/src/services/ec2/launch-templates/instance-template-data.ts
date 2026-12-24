import {
  type CpuOptions,
  DescribeInstanceTypesCommand,
  type EC2Client,
  GetLaunchTemplateDataCommand,
  type _InstanceType,
  type LaunchTemplateInstanceNetworkInterfaceSpecification,
  type RequestLaunchTemplateData,
  type ResponseLaunchTemplateData,
} from '@aws-sdk/client-ec2';
import { type LaunchTemplateData, toLaunchTemplateData } from './launch-settings.js';

const RESERVED_TAG_PREFIX = 'aws:';
const PRIMARY_DEVICE_INDEX = 0;

/** An interface and its addresses belong to the one instance; a template asks for new ones. */
function withoutAddresses(
  item: LaunchTemplateInstanceNetworkInterfaceSpecification,
  isOnlyInterface: boolean,
): LaunchTemplateInstanceNetworkInterfaceSpecification {
  const secondaryCount = (item.PrivateIpAddresses?.length ?? 0) - 1;
  return {
    ...item,
    NetworkInterfaceId: undefined,
    PrivateIpAddress: undefined,
    PrivateIpAddresses: undefined,
    // The emulator cannot launch with new ones, so asking for a count would fail every launch
    Ipv6Addresses: undefined,
    Ipv4Prefixes: undefined,
    Ipv6Prefixes: undefined,
    SecondaryPrivateIpAddressCount: secondaryCount > 0 ? secondaryCount : undefined,
    // EC2 gives a public address only to an instance that launches with one interface
    AssociatePublicIpAddress: isOnlyInterface ? item.AssociatePublicIpAddress : undefined,
  };
}

/** An instance is described with a preference next to its target, which a launch refuses. */
function toReservationRequest(
  specification: ResponseLaunchTemplateData['CapacityReservationSpecification'],
): ResponseLaunchTemplateData['CapacityReservationSpecification'] {
  const target = specification?.CapacityReservationTarget;
  return target?.CapacityReservationId || target?.CapacityReservationResourceGroupArn
    ? { CapacityReservationTarget: target }
    : specification;
}

/** What a template can use again; the raw answer is refused when an instance launches from it. */
function toReusableData(
  data: ResponseLaunchTemplateData,
  hasDefaultCpus: boolean,
): ResponseLaunchTemplateData {
  const interfaces = data.NetworkInterfaces ?? [];
  const hasSubnet = interfaces.some((item) => item.SubnetId);
  const { Placement: placement, MetadataOptions: metadataOptions } = data;
  return {
    ...data,
    MetadataOptions: metadataOptions && { ...metadataOptions, State: undefined },
    NetworkInterfaces: interfaces.map((item) => withoutAddresses(item, interfaces.length === 1)),
    Placement: {
      ...placement,
      GroupName: placement?.GroupName || undefined,
      // The subnet decides the zone
      AvailabilityZone: hasSubnet ? undefined : placement?.AvailabilityZone,
      // IDs that stand next to the name they belong to
      AvailabilityZoneId: undefined,
      GroupId: undefined,
    },
    CapacityReservationSpecification: toReservationRequest(data.CapacityReservationSpecification),
    CpuOptions: hasDefaultCpus ? undefined : data.CpuOptions,
    TagSpecifications: data.TagSpecifications?.map((specification) => ({
      ...specification,
      Tags: specification.Tags?.filter((tag) => !tag.Key?.startsWith(RESERVED_TAG_PREFIX)),
    })),
  };
}

/** Default CPU counts would stay in the template when somebody changes its instance type. */
async function areDefaultCpus(
  client: EC2Client,
  instanceType: _InstanceType | undefined,
  cpus: Pick<CpuOptions, 'CoreCount' | 'ThreadsPerCore'>,
): Promise<boolean> {
  if (!instanceType) return false;
  const response = await client.send(
    new DescribeInstanceTypesCommand({ InstanceTypes: [instanceType] }),
  );
  const defaults = response.InstanceTypes?.[0]?.VCpuInfo;
  return (
    cpus.CoreCount === defaults?.DefaultCores &&
    cpus.ThreadsPerCore === defaults?.DefaultThreadsPerCore
  );
}

async function readReusableData(
  client: EC2Client,
  instanceId: string,
  select: (data: ResponseLaunchTemplateData) => ResponseLaunchTemplateData = (data) => data,
): Promise<ResponseLaunchTemplateData> {
  const response = await client.send(new GetLaunchTemplateDataCommand({ InstanceId: instanceId }));
  const data = select(response.LaunchTemplateData ?? {});
  const { AmdSevSnp, NestedVirtualization, ...cpus } = data.CpuOptions ?? {};
  const hasDefaultCpus =
    !AmdSevSnp && !NestedVirtualization && (await areDefaultCpus(client, data.InstanceType, cpus));
  return toReusableData(data, hasDefaultCpus);
}

/** Every setting of an instance that a launch template can hold. */
export async function readInstanceData(
  client: EC2Client,
  instanceId: string,
): Promise<RequestLaunchTemplateData> {
  return (await readReusableData(client, instanceId)) as RequestLaunchTemplateData;
}

/**
 * What "Launch more like this" copies: like the console, everything except the volumes, which the
 * AMI decides, and the network interfaces besides the primary one. IPv6 addresses and prefixes are
 * left out too.
 */
export async function readInstanceLaunchData(
  client: EC2Client,
  instanceId: string,
): Promise<RequestLaunchTemplateData> {
  const data = await readReusableData(client, instanceId, (all) => ({
    ...all,
    BlockDeviceMappings: undefined,
    NetworkInterfaces: all.NetworkInterfaces?.filter(
      (item) => (item.DeviceIndex ?? PRIMARY_DEVICE_INDEX) === PRIMARY_DEVICE_INDEX,
    ),
  }));
  return data as RequestLaunchTemplateData;
}

/** The settings of an instance as launch template data, for "Create template from instance". */
export async function readInstanceTemplateData(
  client: EC2Client,
  instanceId: string,
): Promise<LaunchTemplateData> {
  return toLaunchTemplateData(await readReusableData(client, instanceId));
}
