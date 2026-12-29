import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import { useState, type ReactNode } from 'react';

import { useFollowLink } from '../../../../components/RouterLink';
import { ManageTagsModal } from '../../components/ManageTagsModal';
import { ec2Paths, LAUNCH_INSTANCE_SEARCH_PARAMS } from '../../ec2-paths';
import {
  ManageEnaExpressModal,
  ManageEnaQueuesModal,
} from '../../network-interfaces/EnaSettingModals';
import { ManageIpAddressesModal } from '../../network-interfaces/ManageIpAddressesModal';
import { attachVolumePath } from '../../volumes/volumes-routes';
import { canChangeState, stateChangeBlocker } from '../instance-rules';
import type { InstanceStateAction, InstanceSummary } from '../instances-types';
import { AssociateElasticIpModal } from './AssociateElasticIpModal';
import { AttachToAutoScalingGroupModal } from './AttachToAutoScalingGroupModal';
import { CapacityReservationSettingsModal } from './CapacityReservationSettingsModal';
import { ChangeInstanceTypeModal } from './ChangeInstanceTypeModal';
import { ChangeSecurityGroupsModal } from './ChangeSecurityGroupsModal';
import { CpuOptionsModal } from './CpuOptionsModal';
import {
  AttachNetworkInterfaceModal,
  DetachNetworkInterfaceModal,
  DetachVolumeModal,
  DisassociateElasticIpModal,
} from './CrossAreaModals';
import { EditUserDataModal } from './EditUserDataModal';
import { InstanceInterfacesModal } from './InstanceInterfacesModal';
import { InstanceStateModal } from './InstanceStateModal';
import {
  AutoRecoveryModal,
  CreditSpecificationModal,
  RebootMigrationModal,
  StopProtectionModal,
} from './LifecycleSettingModals';
import { MetadataOptionsModal } from './MetadataOptionsModal';
import { ModifyIamRoleModal } from './ModifyIamRoleModal';
import { BandwidthModal, HostnameOptionsModal } from './NetworkSettingModals';
import { PlacementModal } from './PlacementModal';
import {
  DetailedMonitoringModal,
  ShutdownBehaviorModal,
  SourceDestCheckModal,
  TerminationProtectionModal,
} from './SettingModals';
import { ScreenshotModal, SystemLogModal } from './TroubleshootModals';
import { WindowsPasswordModal } from './WindowsPasswordModal';

/** The Actions items that open a modal for one instance. */
type SettingAction =
  | 'attach-to-auto-scaling-group'
  | 'stop-protection'
  | 'termination-protection'
  | 'shutdown-behavior'
  | 'auto-recovery'
  | 'reboot-migration'
  | 'placement'
  | 'capacity-reservation'
  | 'credit-specification'
  | 'hostname-options'
  | 'instance-type'
  | 'cpu-options'
  | 'user-data'
  | 'metadata-options'
  | 'manage-tags'
  | 'attach-network-interface'
  | 'detach-network-interface'
  | 'ip-addresses'
  | 'ena-express'
  | 'ena-queues'
  | 'associate-elastic-ip'
  | 'disassociate-elastic-ip'
  | 'source-dest-check'
  | 'bandwidth'
  | 'security-groups'
  | 'iam-role'
  | 'windows-password'
  | 'detach-volume'
  | 'detailed-monitoring'
  | 'system-log'
  | 'screenshot';

type OpenModal =
  | { kind: 'state'; action: InstanceStateAction; instances: InstanceSummary[] }
  | { kind: 'setting'; action: SettingAction; instance: InstanceSummary };

const STATE_ITEMS: ReadonlyArray<{ id: InstanceStateAction; text: string }> = [
  { id: 'stop', text: 'Stop instance' },
  { id: 'start', text: 'Start instance' },
  { id: 'reboot', text: 'Reboot instance' },
  { id: 'hibernate', text: 'Hibernate instance' },
  { id: 'terminate', text: 'Terminate (delete) instance' },
];
const STATE_ACTION_IDS = new Set<string>(STATE_ITEMS.map((item) => item.id));
const STOPPED_ONLY_REASON = 'This action is available when the instance is stopped.';
const BURSTABLE_ONLY_REASON =
  'This action is available for burstable instance types, such as t3.micro.';
const RUNNING_ONLY_REASON = 'This action is available when the instance is running.';
const IN_GROUP_REASON = 'The instance is already part of an Auto Scaling group.';
/** Auto Scaling puts this tag on the instances of a group. */
const AUTO_SCALING_GROUP_TAG = 'aws:autoscaling:groupName';
const WINDOWS_ONLY_REASON = 'This action is available for Windows instances.';
/** The families that earn CPU credits: t2, t3, t3a and t4g, but not t1. */
const BURSTABLE_TYPE_PATTERN = /^t(?!1\.)\d/;
const WINDOWS_PLATFORM_PREFIX = 'Windows';
const CREATE_TEMPLATE_ID = 'create-template';
const LAUNCH_MORE_LIKE_THIS_ID = 'launch-more-like-this';
const CREATE_IMAGE_ID = 'create-image';
const MANAGE_ALARMS_ID = 'manage-alarms';
const ATTACH_VOLUME_ID = 'attach-volume';
// CreateImage takes snapshots of a settled instance, as CreateSnapshots does
const IMAGE_SOURCE_STATES = new Set(['running', 'stopped']);
const SINGLE_ONLY_REASON = 'This action is available for one instance at a time.';
const TERMINATED_REASON = 'This action is not available for a terminated instance.';
const IMAGE_SOURCE_REASON = 'This action is available when the instance is running or stopped.';

/**
 * "Launch instance from template" without a template yet: the launch page asks for one when
 * the parameter is present but empty.
 */
export const LAUNCH_FROM_TEMPLATE_PATH = `${ec2Paths.launchInstance()}?${LAUNCH_INSTANCE_SEARCH_PARAMS.launchTemplateId}=`;

function stateItems(instances: readonly InstanceSummary[]): ButtonDropdownProps.Item[] {
  return STATE_ITEMS.map((item) => ({
    ...item,
    disabled: !canChangeState(item.id, instances),
    disabledReason: stateChangeBlocker(item.id, instances),
  }));
}

/** The actions for one instance. They are off while nothing or more than one is selected. */
function settingsItems(instances: readonly InstanceSummary[]): ButtonDropdownProps.Items {
  const instance = instances.length === 1 ? instances[0] : undefined;
  const isUsable = instance !== undefined && instance.state !== 'terminated';
  const severalReason = instances.length > 1 ? SINGLE_ONLY_REASON : undefined;
  const unusableReason = instance && !isUsable ? TERMINATED_REASON : severalReason;
  const isStopped = instance?.state === 'stopped';
  const canCreateImage = instance !== undefined && IMAGE_SOURCE_STATES.has(instance.state ?? '');
  const item = (id: SettingAction, text: string, enabled = isUsable) => ({
    id,
    text,
    disabled: !enabled,
    disabledReason: enabled ? undefined : unusableReason,
  });
  const stoppedOnly = (id: SettingAction, text: string) => ({
    ...item(id, text, isStopped),
    disabledReason: instance && !isStopped ? STOPPED_ONLY_REASON : severalReason,
  });

  const onlyFor = (id: SettingAction, text: string, applies: boolean, reason: string) => ({
    ...item(id, text, isUsable && applies),
    disabledReason: isUsable && !applies ? reason : unusableReason,
  });
  const isBurstable = BURSTABLE_TYPE_PATTERN.test(instance?.instanceType ?? '');
  const isWindows = instance?.platformDetails?.startsWith(WINDOWS_PLATFORM_PREFIX) ?? false;
  const isInGroup = instance?.tags.some((tag) => tag.key === AUTO_SCALING_GROUP_TAG) ?? false;

  return [
    {
      id: 'instance-settings',
      text: 'Instance settings',
      items: [
        onlyFor(
          'attach-to-auto-scaling-group',
          'Attach to Auto Scaling Group',
          instance?.state === 'running' && !isInGroup,
          isInGroup ? IN_GROUP_REASON : RUNNING_ONLY_REASON,
        ),
        item('stop-protection', 'Change stop protection'),
        item('termination-protection', 'Change termination protection'),
        item('shutdown-behavior', 'Change shutdown behavior'),
        item('auto-recovery', 'Change auto-recovery behavior'),
        item('reboot-migration', 'Change instance migration on reboot'),
        stoppedOnly('instance-type', 'Change instance type'),
        stoppedOnly('cpu-options', 'Change CPU options'),
        stoppedOnly('placement', 'Modify instance placement'),
        stoppedOnly('capacity-reservation', 'Modify Capacity Reservation settings'),
        onlyFor(
          'credit-specification',
          'Change credit specification',
          isBurstable,
          BURSTABLE_ONLY_REASON,
        ),
        item('hostname-options', 'Change resource based naming options'),
        stoppedOnly('user-data', 'Edit user data'),
        item('metadata-options', 'Modify instance metadata options'),
        item('manage-tags', 'Manage tags', instance !== undefined),
      ],
    },
    {
      id: 'networking',
      text: 'Networking',
      items: [
        item('attach-network-interface', 'Attach network interface'),
        item('detach-network-interface', 'Detach network interface'),
        item('ip-addresses', 'Manage IP addresses'),
        item('associate-elastic-ip', 'Associate Elastic IP address'),
        item('disassociate-elastic-ip', 'Disassociate Elastic IP address'),
        item('source-dest-check', 'Change source/destination check'),
        item('ena-express', 'Manage ENA Express'),
        stoppedOnly('ena-queues', 'Manage ENA queues'),
        stoppedOnly('bandwidth', 'Manage bandwidth'),
      ],
    },
    {
      id: 'security',
      text: 'Security',
      items: [
        item('security-groups', 'Change security groups'),
        item('iam-role', 'Modify IAM role'),
        onlyFor('windows-password', 'Get Windows password', isWindows, WINDOWS_ONLY_REASON),
      ],
    },
    {
      id: 'image-and-templates',
      text: 'Image and templates',
      items: [
        {
          id: CREATE_IMAGE_ID,
          text: 'Create image',
          disabled: !canCreateImage,
          disabledReason: instance && !canCreateImage ? IMAGE_SOURCE_REASON : severalReason,
          href: canCreateImage ? ec2Paths.createImage(instance.instanceId) : undefined,
        },
        {
          id: CREATE_TEMPLATE_ID,
          text: 'Create template from instance',
          disabled: !isUsable,
          disabledReason: unusableReason,
          href: isUsable
            ? ec2Paths.createLaunchTemplate({ fromInstanceId: instance.instanceId })
            : undefined,
        },
        {
          id: LAUNCH_MORE_LIKE_THIS_ID,
          text: 'Launch more like this',
          disabled: instance === undefined,
          disabledReason: severalReason,
          href: instance
            ? ec2Paths.launchInstance({ fromInstanceId: instance.instanceId })
            : undefined,
        },
      ],
    },
    {
      id: 'storage',
      text: 'Storage',
      items: [
        {
          id: ATTACH_VOLUME_ID,
          text: 'Attach volume',
          disabled: !isUsable,
          disabledReason: unusableReason,
          href: isUsable ? attachVolumePath({ instanceId: instance.instanceId }) : undefined,
        },
        item('detach-volume', 'Detach volume'),
      ],
    },
    {
      id: 'monitor-and-troubleshoot',
      text: 'Monitor and troubleshoot',
      items: [
        item('detailed-monitoring', 'Manage detailed monitoring'),
        {
          id: MANAGE_ALARMS_ID,
          text: 'Manage CloudWatch alarms',
          disabled: !isUsable,
          disabledReason: unusableReason,
          href: isUsable ? ec2Paths.manageInstanceAlarms(instance.instanceId) : undefined,
        },
        item('system-log', 'Get system log'),
        item('screenshot', 'Get instance screenshot'),
      ],
    },
  ];
}

function SettingModal({
  action,
  instance,
  onDismiss,
}: {
  action: SettingAction;
  instance: InstanceSummary;
  onDismiss: () => void;
}) {
  const props = { instance, onDismiss };
  switch (action) {
    case 'attach-to-auto-scaling-group':
      return <AttachToAutoScalingGroupModal {...props} />;
    case 'stop-protection':
      return <StopProtectionModal {...props} />;
    case 'termination-protection':
      return <TerminationProtectionModal {...props} />;
    case 'shutdown-behavior':
      return <ShutdownBehaviorModal {...props} />;
    case 'auto-recovery':
      return <AutoRecoveryModal {...props} />;
    case 'reboot-migration':
      return <RebootMigrationModal {...props} />;
    case 'placement':
      return <PlacementModal {...props} />;
    case 'capacity-reservation':
      return <CapacityReservationSettingsModal {...props} />;
    case 'credit-specification':
      return <CreditSpecificationModal {...props} />;
    case 'hostname-options':
      return <HostnameOptionsModal {...props} />;
    case 'instance-type':
      return <ChangeInstanceTypeModal {...props} />;
    case 'cpu-options':
      return <CpuOptionsModal {...props} />;
    case 'user-data':
      return <EditUserDataModal {...props} />;
    case 'metadata-options':
      return <MetadataOptionsModal {...props} />;
    case 'manage-tags':
      return (
        <ManageTagsModal
          resourceId={instance.instanceId}
          tags={instance.tags}
          invalidates={['instances']}
          onDismiss={onDismiss}
        />
      );
    case 'attach-network-interface':
      return <AttachNetworkInterfaceModal {...props} />;
    case 'detach-network-interface':
      return <DetachNetworkInterfaceModal {...props} />;
    case 'ip-addresses':
      return (
        <InstanceInterfacesModal {...props} header="Manage IP addresses">
          {(networkInterfaces) => (
            <ManageIpAddressesModal networkInterfaces={networkInterfaces} onDismiss={onDismiss} />
          )}
        </InstanceInterfacesModal>
      );
    case 'ena-express':
      return (
        <InstanceInterfacesModal {...props} header="Manage ENA Express">
          {(networkInterfaces) => (
            <ManageEnaExpressModal networkInterfaces={networkInterfaces} onDismiss={onDismiss} />
          )}
        </InstanceInterfacesModal>
      );
    case 'ena-queues':
      return (
        <InstanceInterfacesModal {...props} header="Manage ENA queues">
          {(networkInterfaces) => (
            <ManageEnaQueuesModal networkInterfaces={networkInterfaces} onDismiss={onDismiss} />
          )}
        </InstanceInterfacesModal>
      );
    case 'associate-elastic-ip':
      return <AssociateElasticIpModal {...props} />;
    case 'disassociate-elastic-ip':
      return <DisassociateElasticIpModal {...props} />;
    case 'source-dest-check':
      return <SourceDestCheckModal {...props} />;
    case 'bandwidth':
      return <BandwidthModal {...props} />;
    case 'security-groups':
      return <ChangeSecurityGroupsModal {...props} />;
    case 'iam-role':
      return <ModifyIamRoleModal {...props} />;
    case 'windows-password':
      return <WindowsPasswordModal {...props} />;
    case 'detach-volume':
      return <DetachVolumeModal {...props} />;
    case 'detailed-monitoring':
      return <DetailedMonitoringModal {...props} />;
    case 'system-log':
      return <SystemLogModal {...props} />;
    case 'screenshot':
      return <ScreenshotModal {...props} />;
  }
}

export interface InstanceActions {
  /** The "Instance state" dropdown. */
  stateMenu: ReactNode;
  /** The "Actions" dropdown. */
  actionsMenu: ReactNode;
  /** The open modal; render it outside SpaceBetween so it takes no space. */
  modal: ReactNode;
}

/**
 * The Instance state and Actions menus of the list and the details page, with the modal of the
 * chosen item. Pass the selected instances; the details page passes its one instance.
 */
export function useInstanceActions(instances: readonly InstanceSummary[]): InstanceActions {
  const followLink = useFollowLink();
  const [openModal, setOpenModal] = useState<OpenModal | null>(null);
  const single = instances.length === 1 ? instances[0] : undefined;
  const close = () => setOpenModal(null);

  function open(id: string): void {
    if (STATE_ACTION_IDS.has(id)) {
      setOpenModal({ kind: 'state', action: id as InstanceStateAction, instances: [...instances] });
    } else if (single) {
      setOpenModal({ kind: 'setting', action: id as SettingAction, instance: single });
    }
  }

  const stateMenu = (
    <ButtonDropdown
      expandToViewport
      disabled={instances.length === 0}
      items={stateItems(instances)}
      onItemClick={({ detail }) => open(detail.id)}
    >
      Instance state
    </ButtonDropdown>
  );

  const actionsMenu = (
    <ButtonDropdown
      // The split panel of the list would cover the lower items
      expandToViewport
      expandableGroups
      filteringType="auto"
      filteringPlaceholder="Filter actions"
      filteringAriaLabel="Filter actions"
      items={[
        {
          expandable: false,
          items: [
            { id: 'launch-instances', text: 'Launch instances', href: ec2Paths.launchInstance() },
            {
              id: 'launch-from-template',
              text: 'Launch instance from template',
              href: LAUNCH_FROM_TEMPLATE_PATH,
            },
          ],
        },
        { expandable: false, items: stateItems(instances) },
        ...settingsItems(instances),
      ]}
      onItemClick={({ detail }) => {
        if (!detail.href) open(detail.id);
      }}
      onItemFollow={followLink}
    >
      Actions
    </ButtonDropdown>
  );

  let modal: ReactNode = null;
  if (openModal?.kind === 'state') {
    modal = (
      <InstanceStateModal
        action={openModal.action}
        instances={openModal.instances}
        onDismiss={close}
      />
    );
  } else if (openModal?.kind === 'setting') {
    modal = (
      <SettingModal action={openModal.action} instance={openModal.instance} onDismiss={close} />
    );
  }

  return { stateMenu, actionsMenu, modal };
}
