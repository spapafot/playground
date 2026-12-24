import type {
  LaunchTemplateInstanceNetworkInterfaceSpecification,
  ResponseLaunchTemplateData,
} from '@aws-sdk/client-ec2';

/** A stored setting that the launch forms have no field for. They keep it as it is. */
export interface LaunchTemplateOtherSetting {
  /** The EC2 name, such as KernelId or Placement.PartitionNumber. */
  name: string;
  /** The device or the resource type it is set for. */
  of: string | null;
  value: string;
}

/** What the forms show: a whole field, only some of its values, or some fields inside it. */
type FormField = true | readonly string[] | { readonly [name: string]: FormField };

const FORM_FIELDS: Readonly<Record<string, FormField>> = {
  ImageId: true,
  InstanceType: true,
  KeyName: true,
  SecurityGroupIds: true,
  Placement: { AvailabilityZone: true, GroupName: true, Tenancy: true, HostId: true },
  // Each of these lists has its own rows below
  NetworkInterfaces: true,
  BlockDeviceMappings: true,
  TagSpecifications: true,
  IamInstanceProfile: { Arn: true },
  InstanceInitiatedShutdownBehavior: true,
  HibernationOptions: true,
  DisableApiTermination: true,
  DisableApiStop: true,
  Monitoring: true,
  EbsOptimized: true,
  CreditSpecification: true,
  PrivateDnsNameOptions: true,
  MaintenanceOptions: { AutoRecovery: true },
  NetworkPerformanceOptions: { BandwidthWeighting: true },
  EnclaveOptions: true,
  CpuOptions: true,
  InstanceMarketOptions: {
    MarketType: true,
    SpotOptions: {
      MaxPrice: true,
      SpotInstanceType: true,
      ValidUntil: true,
      InstanceInterruptionBehavior: true,
    },
  },
  CapacityReservationSpecification: {
    CapacityReservationPreference: ['open', 'none'],
    CapacityReservationTarget: { CapacityReservationId: true },
  },
  MetadataOptions: true,
  UserData: true,
};
const FORM_VOLUME_FIELDS: Readonly<Record<string, FormField>> = {
  SnapshotId: true,
  VolumeSize: true,
  VolumeType: true,
  Iops: true,
  Throughput: true,
  Encrypted: true,
  KmsKeyId: true,
  DeleteOnTermination: true,
};
/** Addresses of the subnet: another subnet has no use for them. */
export const SUBNET_ADDRESS_FIELDS = [
  'PrivateIpAddresses',
  'Ipv4Prefixes',
  'Ipv6Addresses',
  'Ipv6Prefixes',
] as const;
const FORM_INTERFACE_FIELDS: Readonly<Record<string, FormField>> = {
  DeviceIndex: true,
  NetworkInterfaceId: true,
  SubnetId: true,
  Groups: true,
  AssociatePublicIpAddress: true,
  DeleteOnTermination: true,
  Description: true,
  InterfaceType: true,
  PrivateIpAddress: true,
  SecondaryPrivateIpAddressCount: true,
  EnaSrdSpecification: true,
  EnaQueueCount: true,
  ...Object.fromEntries(SUBNET_ADDRESS_FIELDS.map((name) => [name, true as const])),
};
const FORM_TAG_TYPES: readonly string[] = ['instance', 'volume', 'network-interface'];

function isEmpty(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return true;
  return Array.isArray(value) && value.length === 0;
}

/** The addresses of a list, or the value as JSON. */
function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    const texts = value.map((item: object) =>
      Object.values(item).filter((field) => typeof field === 'string'),
    );
    if (texts.every((text) => text.length === 1)) return texts.flat().join(', ');
  }
  return JSON.stringify(value);
}

function otherFields(
  data: object,
  formFields: Readonly<Record<string, FormField>>,
  of: string | null = null,
  path = '',
): LaunchTemplateOtherSetting[] {
  return Object.entries(data).flatMap(([key, value]: [string, unknown]) => {
    const shown = formFields[key];
    if (shown === true || isEmpty(value)) return [];
    const name = `${path}${key}`;
    if (shown === undefined) return [{ name, of, value: textOf(value) }];
    if (Array.isArray(shown)) {
      return shown.includes(value) ? [] : [{ name, of, value: textOf(value) }];
    }
    return otherFields(
      value as object,
      shown as Readonly<Record<string, FormField>>,
      of,
      `${name}.`,
    );
  });
}

/** EC2 reports the first card, the default, for the volumes and interfaces of an instance. */
function withoutFirstCard(data: { EbsCardIndex?: number; NetworkCardIndex?: number }): object {
  return {
    ...data,
    EbsCardIndex: data.EbsCardIndex || undefined,
    NetworkCardIndex: data.NetworkCardIndex || undefined,
  };
}

/** The IDs that EC2 adds next to the names of the zone and the placement group. */
function withoutRepeatedIds(data: ResponseLaunchTemplateData): ResponseLaunchTemplateData {
  const placement = data.Placement;
  if (!placement) return data;
  return {
    ...data,
    Placement: {
      ...placement,
      AvailabilityZoneId: placement.AvailabilityZone ? undefined : placement.AvailabilityZoneId,
      GroupId: placement.GroupName ? undefined : placement.GroupId,
    },
  };
}

/** Everything of a version that the forms have no field for, without its network interfaces. */
export function toOtherSettings(data: ResponseLaunchTemplateData): LaunchTemplateOtherSetting[] {
  return [
    ...otherFields(withoutRepeatedIds(data), FORM_FIELDS),
    ...(data.BlockDeviceMappings ?? []).flatMap((mapping) => {
      const of = mapping.DeviceName ?? null;
      if (mapping.NoDevice !== undefined) return [{ name: 'NoDevice', of, value: 'true' }];
      if (mapping.VirtualName) return [{ name: 'VirtualName', of, value: mapping.VirtualName }];
      return otherFields(withoutFirstCard(mapping.Ebs ?? {}), FORM_VOLUME_FIELDS, of);
    }),
    ...(data.TagSpecifications ?? [])
      .filter(({ ResourceType: type }) => !FORM_TAG_TYPES.includes(type ?? ''))
      .map(({ ResourceType: type, Tags: tags }) => ({
        name: 'Tags',
        of: type ?? null,
        value: (tags ?? []).map((tag) => `${tag.Key}=${tag.Value}`).join(', '),
      })),
  ];
}

export function toOtherInterfaceSettings(
  item: LaunchTemplateInstanceNetworkInterfaceSpecification,
): LaunchTemplateOtherSetting[] {
  return otherFields(withoutFirstCard(item), FORM_INTERFACE_FIELDS);
}

/** The addresses that the template lists one by one, which the forms do not show. */
export function toListedAddresses(
  item: LaunchTemplateInstanceNetworkInterfaceSpecification,
): string[] {
  return [
    ...(item.PrivateIpAddresses ?? []).map((address) => address.PrivateIpAddress),
    ...(item.Ipv4Prefixes ?? []).map((prefix) => prefix.Ipv4Prefix),
    ...(item.Ipv6Addresses ?? []).map((address) => address.Ipv6Address),
    ...(item.Ipv6Prefixes ?? []).map((prefix) => prefix.Ipv6Prefix),
  ].filter((address) => address !== undefined);
}
