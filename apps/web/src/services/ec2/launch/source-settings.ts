import { HOST_TENANCY } from '../dedicated-hosts/dedicated-host-rules';
import type {
  LaunchTemplateData,
  LaunchTemplateOtherSetting,
} from '../launch-templates/launch-templates-types';
import type { LaunchDraft } from './launch-draft';
import { losesListedAddresses } from './launch-interfaces';

/** The settings of the source without a field in the form, by what happens to them. */
export interface SourceSettings {
  kept: string[];
  dropped: string[];
}

export interface SourceContext {
  /** The subnet of the first network interface, chosen here or brought by an existing one. */
  primarySubnetId: string | null;
  /** A launch only overrides its template: what it leaves out, the template still sets. */
  isTemplateLaunch: boolean;
}

type IsReplaced = (
  draft: LaunchDraft,
  stored: LaunchTemplateData,
  isTemplateLaunch: boolean,
) => boolean;

/** The API sends the placement settings as a whole, or not at all when none is left. */
const sendsPlacement = (draft: LaunchDraft, isTemplateLaunch: boolean) =>
  !isTemplateLaunch ||
  draft.availabilityZone !== null ||
  draft.placementGroupName !== null ||
  draft.tenancy !== null;

const changesPlacementGroup: IsReplaced = (draft, stored, isTemplateLaunch) =>
  draft.placementGroupName !== stored.placementGroupName && sendsPlacement(draft, isTemplateLaunch);
const leavesHost: IsReplaced = (draft, stored, isTemplateLaunch) =>
  draft.tenancy !== stored.tenancy &&
  draft.tenancy !== HOST_TENANCY &&
  sendsPlacement(draft, isTemplateLaunch);
const choosesReservation: IsReplaced = (draft) => draft.reservationChoice !== null;

/** The choices of the form that a hidden setting would contradict; the API then drops it. */
const REPLACED_BY: Readonly<Record<string, IsReplaced>> = {
  InstanceRequirements: (draft) => draft.instanceType !== null,
  // A launch adds its groups to those that the template gives by name
  SecurityGroups: (draft, stored, isTemplateLaunch) =>
    !isTemplateLaunch &&
    (draft.firewall === 'create' ||
      (draft.securityGroupIds.length > 0 &&
        draft.securityGroupIds.join() !== stored.securityGroupIds.join())),
  'IamInstanceProfile.Name': (draft) => draft.iamInstanceProfileArn !== null,
  'Placement.PartitionNumber': changesPlacementGroup,
  'Placement.GroupId': changesPlacementGroup,
  'Placement.AvailabilityZoneId': (draft, stored, isTemplateLaunch) =>
    draft.availabilityZone !== stored.availabilityZone && sendsPlacement(draft, isTemplateLaunch),
  'Placement.Affinity': leavesHost,
  'Placement.HostResourceGroupArn': (draft, stored, isTemplateLaunch) =>
    leavesHost(draft, stored, isTemplateLaunch) ||
    (draft.hostId !== null && draft.hostId !== stored.hostId),
  'InstanceMarketOptions.SpotOptions.BlockDurationMinutes': (draft, _stored, isTemplateLaunch) =>
    draft.spot === null && (!isTemplateLaunch || draft.reservedMarket !== null),
  'CapacityReservationSpecification.CapacityReservationPreference': choosesReservation,
  'CapacityReservationSpecification.CapacityReservationTarget.CapacityReservationResourceGroupArn':
    choosesReservation,
};
/** The mappings that make no volume: a volume of the form on the same device replaces them. */
const EMPTY_DEVICE_SETTINGS: readonly string[] = ['NoDevice', 'VirtualName'];

export function settingName({ name, of }: LaunchTemplateOtherSetting): string {
  return of ? `${name} of ${of}` : name;
}

const interfaceName = (index: number) => `network interface ${index + 1}`;

/** The listed addresses that the form's changes leave out, one text for each interface. */
export function leftOutAddresses(
  { interfaces }: LaunchDraft,
  primarySubnetId: string | null,
): string[] {
  return interfaces.flatMap((item, index) =>
    item.stored && losesListedAddresses(item, primarySubnetId)
      ? [`${item.stored.listedAddresses.join(', ')} of ${interfaceName(index)}`]
      : [],
  );
}

/** Without the addresses that are left out: the Network settings name them next to the subnet. */
export function sourceSettingsOf(
  draft: LaunchDraft,
  { primarySubnetId, isTemplateLaunch }: SourceContext,
): SourceSettings {
  const { stored } = draft;
  if (!stored) return { kept: [], dropped: [] };
  const volumes = [...(draft.rootVolume ? [draft.rootVolume] : []), ...draft.additionalVolumes];
  const isReplaced = ({ name, of }: LaunchTemplateOtherSetting) =>
    EMPTY_DEVICE_SETTINGS.includes(name)
      ? volumes.some((volume) => volume.deviceName === of)
      : Boolean(REPLACED_BY[name]?.(draft, stored, isTemplateLaunch));
  // A volume that the user removed takes its settings along
  const removedDevices = stored.blockDevices.flatMap(({ deviceName, isEbs }, sourceIndex) =>
    isEbs && !volumes.some((volume) => volume.sourceIndex === sourceIndex) ? [deviceName] : [],
  );
  const settings = stored.otherSettings.filter(
    ({ name, of }) =>
      of === null || EMPTY_DEVICE_SETTINGS.includes(name) || !removedDevices.includes(of),
  );
  const ofInterfaces = draft.interfaces.flatMap((item, index) => {
    if (!item.stored) return [];
    const { networkInterfaceId, listedAddresses, otherSettings } = item.stored;
    // An existing interface brings its own settings
    if (item.networkInterfaceId && item.networkInterfaceId !== networkInterfaceId) return [];
    const of = interfaceName(index);
    const keepsAddresses =
      listedAddresses.length > 0 && !losesListedAddresses(item, primarySubnetId);
    return [
      ...otherSettings.map((setting) => settingName({ ...setting, of })),
      ...(keepsAddresses ? [`${listedAddresses.join(', ')} of ${of}`] : []),
    ];
  });
  return {
    kept: [...settings.filter((setting) => !isReplaced(setting)).map(settingName), ...ofInterfaces],
    dropped: settings.filter(isReplaced).map(settingName),
  };
}
