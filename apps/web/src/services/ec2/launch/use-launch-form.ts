import { useCallback, useEffect, useState } from 'react';

import { useCapacityReservations } from '../capacity-reservations/capacity-reservations-queries';
import { HOST_TENANCY, roomFor } from '../dedicated-hosts/dedicated-host-rules';
import { useDedicatedHosts } from '../dedicated-hosts/dedicated-hosts-queries';
import { useAmiProducts } from '../images/images-queries';
import type { ImageSummary } from '../images/images-types';
import { useKeyPairs } from '../key-pairs/key-pairs-queries';
import { useNetworkInterfaces } from '../network-interfaces/network-interfaces-queries';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { useInstanceTypes } from '../shared/instance-types-queries';
import { useSecurityGroupOptions, useSubnets, useVpcs } from '../shared/network-queries';
import { instanceTypeForArchitecture } from './instance-type-options';
import { fitAdvancedDraft } from './launch-advanced';
import { fitInterfaces } from './launch-interfaces';
import {
  nextLaunchWizardName,
  usesExistingInterface,
  validateLaunchDraft,
  withHibernationEncryption,
  type LaunchDraft,
  type LaunchFormMode,
} from './launch-draft';
import { defaultRootVolume, fitRootVolume, hasEbsRoot, storageSummary } from './launch-volumes';
import type { SummaryValues } from './SummaryPanel';
import { imageProblemText, useLaunchImage } from './use-launch-image';

function typeOf(
  instanceTypes: readonly InstanceTypeSummary[] | undefined,
  instanceType: string | null,
): InstanceTypeSummary | undefined {
  return instanceTypes?.find((type) => type.instanceType === instanceType);
}

/** Clears what the chosen instance type does not support. */
function fitToInstanceType(
  draft: LaunchDraft,
  instanceType: InstanceTypeSummary | undefined,
): LaunchDraft {
  return {
    ...fitAdvancedDraft(draft, instanceType),
    interfaces: fitInterfaces(draft.interfaces, instanceType),
  };
}

interface LaunchFormOptions {
  fromTemplate?: boolean;
  autoScalingGuidance?: boolean;
}

/**
 * The state and lookups every launch form shares: the draft, the AMIs and instance types it
 * draws from, the derived launch-wizard group name, the validation and the Summary values.
 */
export function useLaunchForm(
  mode: LaunchFormMode,
  initialDraft: () => LaunchDraft,
  options: LaunchFormOptions = {},
) {
  const [draft, setDraft] = useState<LaunchDraft>(initialDraft);
  const { images, products } = useAmiProducts('public');
  const instanceTypes = useInstanceTypes();
  const subnets = useSubnets();
  const vpcs = useVpcs();
  const keyPairs = useKeyPairs();
  const capacityReservations = useCapacityReservations({
    enabled: draft.reservationChoice === 'target',
  });
  const dedicatedHosts = useDedicatedHosts({ enabled: draft.tenancy === HOST_TENANCY });
  const { image, error: imageError } = useLaunchImage(draft.imageId);
  // An existing first interface takes the place of the VPC and Subnet fields
  const existingInterfaceId = draft.interfaces[0]?.networkInterfaceId ?? null;
  const networkInterfaces = useNetworkInterfaces({ enabled: existingInterfaceId !== null });
  const existingInterface = existingInterfaceId
    ? networkInterfaces.data?.find((item) => item.networkInterfaceId === existingInterfaceId)
    : undefined;
  const primarySubnetId = existingInterfaceId
    ? (existingInterface?.subnetId ?? null)
    : draft.subnetId;
  const subnet = subnets.data?.find((item) => item.subnetId === primarySubnetId);
  const subnetZone = subnet?.availabilityZone ?? existingInterface?.availabilityZone ?? null;
  const placedVpcId = existingInterface?.vpcId ?? subnet?.vpcId ?? null;
  // A template brings its subnet or interface without the VPC, which the launch form shows
  useEffect(() => {
    if (mode !== 'launch' || !placedVpcId) return;
    setDraft((current) =>
      current.vpcId === placedVpcId ? current : { ...current, vpcId: placedVpcId },
    );
  }, [mode, placedVpcId]);
  const defaultVpcId = vpcs.data?.find((vpc) => vpc.isDefault)?.vpcId;
  // The template forms have no VPC field: groups go to the subnet's VPC or the default one
  const groupVpcId = (mode === 'launch' ? draft.vpcId : (placedVpcId ?? defaultVpcId)) ?? undefined;
  const groupOptions = useSecurityGroupOptions(groupVpcId, { includeAssociated: true });
  const wizardGroupName = nextLaunchWizardName(
    (groupOptions.data ?? []).map((group) => group.groupName),
  );
  const instanceTypeList = instanceTypes.data?.instanceTypes;
  const selectedType = typeOf(instanceTypeList, draft.instanceType);

  const reservation = capacityReservations.data?.find(
    (item) => item.capacityReservationId === draft.capacityReservationId,
  );
  const host =
    draft.tenancy === HOST_TENANCY
      ? dedicatedHosts.data?.find((item) => item.hostId === draft.hostId)
      : undefined;
  /** The zone the launch must run in, because its reservation or its host is there. */
  const capacityZone = reservation?.availabilityZone ?? host?.availabilityZone ?? null;

  const capacityRoom = reservation
    ? { name: 'Capacity Reservation', room: reservation.availableInstanceCount }
    : host && draft.instanceType
      ? { name: 'Dedicated Host', room: roomFor(host, draft.instanceType) }
      : null;

  const update = useCallback(
    (changes: Partial<LaunchDraft>) => {
      setDraft((current) => {
        const next = { ...current, ...changes };
        return next.instanceType === current.instanceType
          ? next
          : fitToInstanceType(next, typeOf(instanceTypeList, next.instanceType));
      });
    },
    [instanceTypeList],
  );

  const selectImage = useCallback(
    (next: ImageSummary | null) => {
      setDraft((current) => {
        const rootVolume = !hasEbsRoot(next ?? undefined)
          ? null
          : mode === 'launch'
            ? (fitRootVolume(current.rootVolume, next ?? undefined, image) ??
              defaultRootVolume(next ?? undefined))
            : fitRootVolume(current.rootVolume, next ?? undefined, image);
        const instanceType = instanceTypeForArchitecture(
          instanceTypeList ?? [],
          current.instanceType,
          next?.architecture ?? null,
        );
        const changed = withHibernationEncryption({
          ...current,
          imageId: next?.imageId ?? null,
          rootVolume,
          instanceType,
        });
        return instanceType === current.instanceType
          ? changed
          : fitToInstanceType(changed, typeOf(instanceTypeList, instanceType));
      });
    },
    [mode, image, instanceTypeList],
  );

  const errors = validateLaunchDraft(draft, {
    mode,
    fromTemplate: options.fromTemplate,
    autoScalingGuidance: options.autoScalingGuidance,
    instanceTypeZones: selectedType?.availabilityZones ?? null,
    subnetZone,
    interfaces: {
      instanceType: selectedType,
      unknownInterfaceId: primarySubnetId ? null : existingInterfaceId,
      cidrBlockOf: (item) =>
        subnets.data?.find(({ subnetId }) => subnetId === (item.subnetId ?? primarySubnetId))
          ?.cidrBlock ?? null,
    },
    image,
    capacityReservations: capacityReservations.data,
    dedicatedHosts: dedicatedHosts.data,
    keyNames: keyPairs.data?.map((keyPair) => keyPair.keyName) ?? null,
  });

  const groupNames = (groupOptions.data ?? [])
    .filter((group) => draft.securityGroupIds.includes(group.groupId))
    .map((group) => group.groupName);
  const summary: SummaryValues = {
    imageName: image?.name ?? null,
    imageId: draft.imageId,
    instanceType: draft.instanceType,
    firewall: usesExistingInterface(draft)
      ? `The groups of ${draft.interfaces[0]?.networkInterfaceId}`
      : draft.firewall === 'create'
        ? 'New security group'
        : groupNames.length > 0
          ? groupNames.join(', ')
          : draft.securityGroupIds.join(', ') || '-',
    storage: storageSummary(draft.rootVolume, draft.additionalVolumes),
  };

  return {
    draft,
    setDraft,
    update,
    selectImage,
    image,
    /** Why the chosen AMI, such as the one of a template, is not there or can't be used. */
    imageProblem: imageProblemText(draft.imageId, { image, error: imageError }),
    images,
    products,
    instanceTypes,
    selectedType,
    errors,
    summary,
    wizardGroupName,
    groupVpcId,
    /** The subnet of the first interface; null while it is open. */
    primarySubnetId,
    /** The zone every interface must be in, or null while it is open. */
    subnetZone,
    /** The subnet of an existing first interface, which other new interfaces share. */
    existingInterfaceSubnetId: existingInterface?.subnetId ?? null,
    capacityZone,
    /** How many instances the chosen Dedicated Host or reservation takes; null without one. */
    capacityRoom,
  };
}

export type LaunchForm = ReturnType<typeof useLaunchForm>;
