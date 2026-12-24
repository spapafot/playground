import type {
  LaunchTemplateNetworkInterface,
  LaunchTemplateOtherSetting,
  NetworkInterfaceInput,
} from '../launch-templates/launch-templates-types';
import { DUPLICATE_ADDRESS_ERROR, validateNewIpv4 } from '../network-interfaces/ip-address-drafts';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';

const MAX_DESCRIPTION_LENGTH = 255;
const MAX_SECURITY_GROUPS = 5;
/** EC2's own limit, for a launch whose instance type is not chosen yet. */
const MAX_SECONDARY_IP_COUNT = 63;

export type InterfaceType = 'interface' | 'efa' | 'efa-only';

/** "Network interface <n>" of Advanced network configuration; the first is the primary one. */
export interface NetworkInterfaceDraft {
  /** Names the row while interfaces are added and removed. */
  id: string;
  /** The position in the source of the form; null for an interface added here. */
  sourceIndex: number | null;
  /** An existing interface to attach; null creates a new one. */
  networkInterfaceId: string | null;
  description: string;
  /** null: the subnet of the primary interface, whose subnet is the form's Subnet field. */
  subnetId: string | null;
  /** Not used on the primary interface, which has the groups of the form's Firewall fields. */
  securityGroupIds: string[];
  privateIpAddress: string;
  secondaryIpCount: string;
  interfaceType: InterfaceType | null;
  enaExpress: boolean | null;
  enaExpressUdp: boolean | null;
  /** A power of 2; null keeps the default of the instance type. */
  enaQueueCount: string | null;
  deleteOnTermination: boolean | null;
  /** null for an interface added here. */
  stored: StoredInterface | null;
}

/** What the source of the form stores for an interface without a field to show it. */
interface StoredInterface {
  networkInterfaceId: string | null;
  /** The subnet of the listed addresses. */
  subnetId: string | null;
  listedAddresses: string[];
  otherSettings: LaunchTemplateOtherSetting[];
}

export interface NetworkInterfaceErrors {
  description?: string;
  subnetId?: string;
  securityGroupIds?: string;
  privateIpAddress?: string;
  secondaryIpCount?: string;
  interfaceType?: string;
}

export function newInterface(deleteOnTermination: boolean | null): NetworkInterfaceDraft {
  return {
    id: crypto.randomUUID(),
    sourceIndex: null,
    networkInterfaceId: null,
    description: '',
    subnetId: null,
    securityGroupIds: [],
    privateIpAddress: '',
    secondaryIpCount: '',
    interfaceType: null,
    enaExpress: null,
    enaExpressUdp: null,
    enaQueueCount: null,
    deleteOnTermination,
    stored: null,
  };
}

/** The new subnet has no use for the listed addresses, and an existing interface has its own. */
export function losesListedAddresses(
  item: NetworkInterfaceDraft,
  primarySubnetId: string | null,
): boolean {
  if (!item.stored?.listedAddresses.length) return false;
  const isReplaced =
    item.networkInterfaceId !== null && item.networkInterfaceId !== item.stored.networkInterfaceId;
  return isReplaced || (item.subnetId ?? primarySubnetId) !== item.stored.subnetId;
}

/** With one row changed. Another first interface can be in another zone, so subnets start over. */
export function changeInterface(
  interfaces: readonly NetworkInterfaceDraft[],
  changed: NetworkInterfaceDraft,
): NetworkInterfaceDraft[] {
  const [primary] = interfaces;
  const movesPrimary =
    primary?.id === changed.id && primary.networkInterfaceId !== changed.networkInterfaceId;
  return interfaces.map((item) => {
    if (item.id === changed.id) return changed;
    return movesPrimary ? { ...item, subnetId: null } : item;
  });
}

/** Without a row; the next one becomes the primary interface when the first is removed. */
export function removeInterface(
  interfaces: readonly NetworkInterfaceDraft[],
  id: string,
): NetworkInterfaceDraft[] {
  return interfaces
    .filter((item) => item.id !== id)
    .map((item, index) => (index === 0 ? { ...item, subnetId: null, securityGroupIds: [] } : item));
}

/** Clears what the new instance type does not support. */
export function fitInterfaces(
  interfaces: readonly NetworkInterfaceDraft[],
  instanceType: InstanceTypeSummary | undefined,
): NetworkInterfaceDraft[] {
  if (!instanceType) return [...interfaces];
  const { elasticFabricAdapter, enaExpress, enaQueues } = instanceType.launchSupport;
  return interfaces.map((item) => ({
    ...item,
    interfaceType:
      elasticFabricAdapter || item.interfaceType === 'interface' ? item.interfaceType : null,
    enaExpress: enaExpress ? item.enaExpress : null,
    enaExpressUdp: enaExpress ? item.enaExpressUdp : null,
    enaQueueCount:
      enaQueues && Number(item.enaQueueCount) <= enaQueues.maximum ? item.enaQueueCount : null,
  }));
}

function toInterfaceInput(item: NetworkInterfaceDraft): NetworkInterfaceInput {
  const source = item.sourceIndex === null ? {} : { sourceIndex: item.sourceIndex };
  if (item.networkInterfaceId) return { ...source, networkInterfaceId: item.networkInterfaceId };
  return {
    ...source,
    ...(item.description ? { description: item.description } : {}),
    ...(item.subnetId ? { subnetId: item.subnetId } : {}),
    ...(item.securityGroupIds.length > 0 ? { securityGroupIds: item.securityGroupIds } : {}),
    ...(item.privateIpAddress ? { privateIpAddress: item.privateIpAddress } : {}),
    ...(item.secondaryIpCount
      ? { secondaryPrivateIpAddressCount: Number(item.secondaryIpCount) }
      : {}),
    ...(item.interfaceType ? { interfaceType: item.interfaceType } : {}),
    ...(item.enaExpress === null ? {} : { enaExpress: item.enaExpress }),
    ...(item.enaExpress && item.enaExpressUdp !== null
      ? { enaExpressUdp: item.enaExpressUdp }
      : {}),
    ...(item.enaQueueCount ? { enaQueueCount: Number(item.enaQueueCount) } : {}),
    ...(item.deleteOnTermination === null ? {} : { deleteOnTermination: item.deleteOnTermination }),
  };
}

/**
 * A new interface without a subnet of its own is in the subnet of the first one. The API knows
 * that subnet from the settings, except when the first interface exists already.
 */
export function toInterfaceInputs(
  interfaces: readonly NetworkInterfaceDraft[],
  existingInterfaceSubnetId: string | null = null,
): {
  primaryInterface?: NetworkInterfaceInput;
  additionalInterfaces?: NetworkInterfaceInput[];
} {
  const [primary, ...additional] = interfaces.map((item, index) =>
    toInterfaceInput(
      index === 0 ? item : { ...item, subnetId: item.subnetId ?? existingInterfaceSubnetId },
    ),
  );
  return {
    primaryInterface: primary,
    additionalInterfaces: additional.length > 0 ? additional : undefined,
  };
}

export function interfacesFromTemplate(
  interfaces: readonly LaunchTemplateNetworkInterface[],
  primarySubnetId: string | null,
): NetworkInterfaceDraft[] {
  return interfaces
    .map((item, sourceIndex) => ({ ...item, sourceIndex }))
    .sort((a, b) => (a.deviceIndex ?? 0) - (b.deviceIndex ?? 0))
    .map((item, index) => ({
      ...newInterface(item.deleteOnTermination),
      sourceIndex: item.sourceIndex,
      networkInterfaceId: item.networkInterfaceId,
      description: item.description ?? '',
      // The form's own Subnet and Firewall fields hold those of the primary interface
      subnetId: index === 0 ? null : item.subnetId,
      securityGroupIds: index === 0 ? [] : item.groupIds,
      privateIpAddress: item.privateIpAddress ?? '',
      secondaryIpCount: item.secondaryPrivateIpAddressCount
        ? String(item.secondaryPrivateIpAddressCount)
        : '',
      interfaceType:
        (['interface', 'efa', 'efa-only'] as const).find((type) => type === item.interfaceType) ??
        null,
      enaExpress: item.enaExpress,
      enaExpressUdp: item.enaExpressUdp,
      enaQueueCount: item.enaQueueCount ? String(item.enaQueueCount) : null,
      stored: {
        networkInterfaceId: item.networkInterfaceId,
        subnetId: item.subnetId ?? primarySubnetId,
        listedAddresses: item.listedAddresses,
        otherSettings: item.otherSettings,
      },
    }));
}

/** A network interface or an address can be on one instance only. */
export function allowsOneInstanceOnly(interfaces: readonly NetworkInterfaceDraft[]): boolean {
  return interfaces.some((item) => item.networkInterfaceId ?? item.privateIpAddress);
}

export interface InterfaceContext {
  instanceType: InstanceTypeSummary | undefined;
  /** The existing first interface with a subnet that is not known: loading, or deleted. */
  unknownInterfaceId?: string | null;
  /** The address block of the interface's subnet, or null while no subnet is chosen. */
  cidrBlockOf: (item: NetworkInterfaceDraft) => string | null;
}

function validateInterface(
  item: NetworkInterfaceDraft,
  isPrimary: boolean,
  { instanceType, unknownInterfaceId, cidrBlockOf }: InterfaceContext,
  otherAddresses: readonly string[],
): NetworkInterfaceErrors {
  if (item.networkInterfaceId) return {};
  const errors: NetworkInterfaceErrors = {};
  if (item.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Descriptions can have up to ${MAX_DESCRIPTION_LENGTH} characters.`;
  }
  if (!isPrimary && !item.subnetId && unknownInterfaceId) {
    errors.subnetId = `The subnet of ${unknownInterfaceId} is not known. Choose a subnet.`;
  }
  if (item.securityGroupIds.length > MAX_SECURITY_GROUPS) {
    errors.securityGroupIds = `Choose up to ${MAX_SECURITY_GROUPS} security groups.`;
  }
  if (item.privateIpAddress) {
    const addressError = otherAddresses.includes(item.privateIpAddress)
      ? DUPLICATE_ADDRESS_ERROR
      : validateNewIpv4(item.privateIpAddress, cidrBlockOf(item));
    if (addressError) errors.privateIpAddress = addressError;
  }
  if (item.secondaryIpCount) {
    const count = Number(item.secondaryIpCount);
    // One address of the interface is its primary one
    const limit = (instanceType?.details.ipv4AddressesPerInterface ?? 0) - 1;
    const maximum = limit > 0 ? limit : MAX_SECONDARY_IP_COUNT;
    if (!Number.isInteger(count) || count < 1 || count > maximum) {
      const range = maximum === 1 ? '1' : `a number from 1 to ${maximum}`;
      errors.secondaryIpCount = `Enter ${range}, or leave the field empty.`;
    }
  }
  if (isPrimary && item.interfaceType === 'efa-only') {
    errors.interfaceType = 'The first network interface cannot be EFA-only.';
  }
  return errors;
}

/** One entry per interface, undefined when all of them are valid. */
export function validateInterfaces(
  interfaces: readonly NetworkInterfaceDraft[],
  context: InterfaceContext,
): NetworkInterfaceErrors[] | undefined {
  const addresses = interfaces.map((item) => item.privateIpAddress);
  const errors = interfaces.map((item, index) =>
    validateInterface(item, index === 0, context, addresses.slice(0, index)),
  );
  return errors.some((entry) => Object.keys(entry).length > 0) ? errors : undefined;
}

/** null: no limit is known, because no type is chosen. */
export function interfaceLimitOf(instanceType: InstanceTypeSummary | undefined): number | null {
  return instanceType?.details.maximumNetworkInterfaces ?? null;
}
