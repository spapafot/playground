import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { vpcPaths } from '../../vpc/vpc-paths';
import { ManageTagsModal } from '../components/ManageTagsModal';
import { DisassociateElasticIpModal } from '../elastic-ips/ElasticIpModals';
import { AssociateAddressModal } from './AssociateAddressModal';
import { ManageEnaExpressModal, ManageEnaQueuesModal } from './EnaSettingModals';
import { ManageIpAddressesModal } from './ManageIpAddressesModal';
import { ManagePrefixesModal } from './ManagePrefixesModal';
import {
  AttachNetworkInterfaceModal,
  ChangeDescriptionModal,
  ChangeSecurityGroupsModal,
  ChangeSourceDestCheckModal,
  ChangeTerminationBehaviorModal,
  DeleteNetworkInterfacesModal,
  DetachNetworkInterfaceModal,
  ModifyIdleTimeoutModal,
} from './NetworkInterfaceModals';
import type { NetworkInterfaceSummary } from './network-interface-types';
import { PublicHostnameTypeModal } from './PublicHostnameTypeModal';

type ActionId =
  | 'attach'
  | 'detach'
  | 'delete'
  | 'ip-addresses'
  | 'prefixes'
  | 'hostname-type'
  | 'ena-express'
  | 'ena-queues'
  | 'associate-address'
  | 'disassociate-address'
  | 'security-groups'
  | 'source-dest-check'
  | 'termination'
  | 'idle-timeout'
  | 'description'
  | 'tags';

/** Opens a page; every other item opens a dialog. */
const CREATE_FLOW_LOG_ID = 'create-flow-log';
const PRIMARY_DEVICE_INDEX = 0;
const NOT_ATTACHED_REASON = 'The network interface is not attached.';
const MANAGED_REASON =
  'An AWS service manages this network interface, such as a NAT gateway or an endpoint. You can only change its tags and flow logs.';
/** Their rows are what the interface holds now, so a save after a refused one can go through. */
const LIVE_ACTIONS = new Set<ActionId>(['ip-addresses', 'prefixes']);
const MANAGED_INTERFACE_ACTIONS = new Set<string | undefined>([CREATE_FLOW_LOG_ID, 'tags']);

/** The dialog keeps its interfaces, as the list drops deleted ones before the dialog is done. */
interface OpenAction {
  id: ActionId;
  networkInterfaces: readonly NetworkInterfaceSummary[];
}

interface NetworkInterfaceActionsProps {
  /** The selected interfaces; most actions need exactly one. */
  selected: readonly NetworkInterfaceSummary[];
  onDeleted: (networkInterfaceIds: string[]) => void;
}

export function isPrimaryInterface(networkInterface: NetworkInterfaceSummary): boolean {
  return networkInterface.attachment?.deviceIndex === PRIMARY_DEVICE_INDEX;
}

function detachDisabledReason(single: NetworkInterfaceSummary | undefined): string | undefined {
  if (!single) return undefined;
  if (!single.attachment) return NOT_ATTACHED_REASON;
  if (isPrimaryInterface(single)) {
    return "The primary network interface of an instance can't be detached.";
  }
  return undefined;
}

/** EC2 lets nobody change an interface that a service uses. A left-over one can be deleted. */
function isManagedInterface({ requesterManaged, status }: NetworkInterfaceSummary): boolean {
  return requesterManaged && status !== 'available';
}

function disableForManagedInterface(items: ButtonDropdownProps.Items): ButtonDropdownProps.Items {
  return items.map((item) => {
    if ('items' in item) return { ...item, items: disableForManagedInterface(item.items) };
    if (MANAGED_INTERFACE_ACTIONS.has(item.id)) return item;
    return { ...item, disabled: true, disabledReason: MANAGED_REASON };
  });
}

function currentOf(
  opened: NetworkInterfaceSummary,
  selected: readonly NetworkInterfaceSummary[],
): NetworkInterfaceSummary {
  return (
    selected.find(({ networkInterfaceId }) => networkInterfaceId === opened.networkInterfaceId) ??
    opened
  );
}

interface NetworkInterfaceActionModalProps extends OpenAction {
  onDismiss: () => void;
  onDeleted: (networkInterfaceIds: string[]) => void;
}

function NetworkInterfaceActionModal({
  id,
  networkInterfaces,
  onDismiss,
  onDeleted,
}: NetworkInterfaceActionModalProps) {
  const [networkInterface] = networkInterfaces;
  if (!networkInterface) return null;
  const props = { networkInterface, onDismiss };
  switch (id) {
    case 'attach':
      return <AttachNetworkInterfaceModal {...props} />;
    case 'detach':
      return <DetachNetworkInterfaceModal {...props} />;
    case 'ip-addresses':
      return <ManageIpAddressesModal networkInterfaces={networkInterfaces} onDismiss={onDismiss} />;
    case 'prefixes':
      return <ManagePrefixesModal {...props} />;
    case 'hostname-type':
      return <PublicHostnameTypeModal {...props} />;
    case 'ena-express':
      return <ManageEnaExpressModal networkInterfaces={networkInterfaces} onDismiss={onDismiss} />;
    case 'ena-queues':
      return <ManageEnaQueuesModal networkInterfaces={networkInterfaces} onDismiss={onDismiss} />;
    case 'associate-address':
      return <AssociateAddressModal {...props} />;
    case 'disassociate-address':
      return (
        <DisassociateElasticIpModal
          address={{
            allocationId: networkInterface.allocationId ?? '',
            associationId: networkInterface.associationId,
            publicIp: networkInterface.publicIp ?? '',
            instanceId: networkInterface.attachment?.instanceId ?? null,
            networkInterfaceId: networkInterface.networkInterfaceId,
          }}
          onDismiss={onDismiss}
        />
      );
    case 'security-groups':
      return <ChangeSecurityGroupsModal {...props} />;
    case 'source-dest-check':
      return <ChangeSourceDestCheckModal {...props} />;
    case 'termination':
      return <ChangeTerminationBehaviorModal {...props} />;
    case 'idle-timeout':
      return <ModifyIdleTimeoutModal {...props} />;
    case 'description':
      return <ChangeDescriptionModal {...props} />;
    case 'tags':
      return (
        <ManageTagsModal
          resourceId={networkInterface.networkInterfaceId}
          tags={networkInterface.tags}
          invalidates={['network-interfaces']}
          onDismiss={onDismiss}
        />
      );
    case 'delete':
      return (
        <DeleteNetworkInterfacesModal
          networkInterfaces={networkInterfaces}
          onDismiss={onDismiss}
          onDeleted={onDeleted}
        />
      );
  }
}

/** The list's and the detail page's "Actions" menu with its dialogs. */
export function NetworkInterfaceActions({ selected, onDeleted }: NetworkInterfaceActionsProps) {
  const navigate = useNavigate();
  const [openAction, setOpenAction] = useState<OpenAction | null>(null);
  const single = selected.length === 1 ? selected[0] : undefined;
  const isAvailable = single?.status === 'available' && !single.attachment;
  const detachReason = detachDisabledReason(single);
  const hasPublicAddress = Boolean(single?.publicIp) || Boolean(single?.ipv6Addresses.length);
  const notAttachedReason = single && !single.attachment ? NOT_ATTACHED_REASON : undefined;
  const close = () => setOpenAction(null);

  const items: ButtonDropdownProps.Items = [
    { id: 'attach', text: 'Attach', disabled: !isAvailable },
    {
      id: 'detach',
      text: 'Detach',
      disabled: !single || detachReason !== undefined,
      disabledReason: detachReason,
    },
    { id: 'delete', text: 'Delete', disabled: selected.length === 0 },
    {
      text: 'Networking',
      items: [
        { id: 'ip-addresses', text: 'Manage IP addresses', disabled: !single },
        { id: 'prefixes', text: 'Manage prefixes', disabled: !single },
        { id: 'associate-address', text: 'Associate address', disabled: !single },
        {
          id: 'disassociate-address',
          text: 'Disassociate address',
          disabled: !single?.allocationId,
          disabledReason:
            single && !single.allocationId
              ? 'The network interface has no Elastic IP address.'
              : undefined,
        },
        {
          id: 'hostname-type',
          text: 'Modify public hostname type',
          disabled: !single || !hasPublicAddress,
          disabledReason:
            single && !hasPublicAddress
              ? 'The network interface has no public IPv4 address and no IPv6 address.'
              : undefined,
        },
        {
          id: 'ena-express',
          text: 'Manage ENA Express',
          disabled: !single?.attachment,
          disabledReason: notAttachedReason,
        },
        {
          id: 'ena-queues',
          text: 'Manage ENA queues',
          disabled: !single?.attachment,
          disabledReason: notAttachedReason,
        },
      ],
    },
    {
      text: 'Security',
      items: [
        { id: 'security-groups', text: 'Change security groups', disabled: !single },
        { id: 'source-dest-check', text: 'Change source/dest. check', disabled: !single },
      ],
    },
    {
      text: 'Monitoring',
      items: [{ id: CREATE_FLOW_LOG_ID, text: 'Create flow log', disabled: selected.length === 0 }],
    },
    {
      text: 'Settings',
      items: [
        { id: 'termination', text: 'Change termination behavior', disabled: !single?.attachment },
        { id: 'description', text: 'Change description', disabled: !single },
        {
          id: 'idle-timeout',
          text: 'Modify idle connection tracking timeout',
          disabled: !single,
        },
        { id: 'tags', text: 'Manage tags', disabled: !single },
      ],
    },
  ];

  function onItemClick(id: string): void {
    if (id === CREATE_FLOW_LOG_ID) {
      const networkInterfaceIds = selected.map(({ networkInterfaceId }) => networkInterfaceId);
      navigate(vpcPaths.createFlowLog(networkInterfaceIds));
      return;
    }
    setOpenAction({ id: id as ActionId, networkInterfaces: [...selected] });
  }

  return (
    <>
      <ButtonDropdown
        items={selected.some(isManagedInterface) ? disableForManagedInterface(items) : items}
        expandableGroups={false}
        onItemClick={({ detail }) => onItemClick(detail.id)}
      >
        Actions
      </ButtonDropdown>
      {openAction && (
        <NetworkInterfaceActionModal
          id={openAction.id}
          networkInterfaces={
            LIVE_ACTIONS.has(openAction.id)
              ? openAction.networkInterfaces.map((opened) => currentOf(opened, selected))
              : openAction.networkInterfaces
          }
          onDismiss={close}
          onDeleted={onDeleted}
        />
      )}
    </>
  );
}
