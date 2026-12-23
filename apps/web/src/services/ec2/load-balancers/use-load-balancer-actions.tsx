import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import { useState, type ReactNode } from 'react';

import type { LoadBalancerSummary } from './load-balancer-types';
import {
  DeleteLoadBalancerModal,
  EditLoadBalancerAttributesModal,
  EditClassicAttributesModal,
  EditSecurityGroupsModal,
  LoadBalancerTagsModal,
} from './LoadBalancerModals';
import { EditIpAddressTypeModal, EditSubnetsModal } from './NetworkSettingsModals';

type ActionId =
  | 'edit-ip-address-type'
  | 'edit-subnets'
  | 'edit-security-groups'
  | 'edit-attributes'
  | 'manage-tags'
  | 'delete';

/** A Network Load Balancer can only change security groups when it was created with some. */
export function canEditSecurityGroups(loadBalancer: LoadBalancerSummary): boolean {
  if (loadBalancer.type === 'network') return loadBalancer.securityGroups.length > 0;
  return loadBalancer.type === 'application' || loadBalancer.type === 'classic';
}

/**
 * The Actions menu of the list and the detail page, for exactly one load balancer, plus the
 * modal of the chosen item. Items in the console's order; the ones Playground leaves out are
 * listed in the spec.
 */
export function useLoadBalancerActions(
  loadBalancer: LoadBalancerSummary | undefined,
  options: { ariaLabel?: string; onDeleted?: () => void } = {},
): { actionsMenu: ReactNode; modal: ReactNode } {
  // The modal keeps its own load balancer: a delete takes the row, and so the selection, away
  const [open, setOpen] = useState<{ action: ActionId; target: LoadBalancerSummary } | null>(null);
  const close = () => setOpen(null);
  // A Classic Load Balancer has no IP address type, and its RemoveTags is a stub on the emulator
  const isElbv2 = loadBalancer !== undefined && loadBalancer.type !== 'classic';
  const items: ButtonDropdownProps.Item[] = [
    { id: 'edit-ip-address-type', text: 'Edit IP address type', disabled: !isElbv2 },
    { id: 'edit-subnets', text: 'Edit subnets', disabled: !loadBalancer },
    {
      id: 'edit-security-groups',
      text: 'Edit security groups',
      disabled: !loadBalancer || !canEditSecurityGroups(loadBalancer),
    },
    { id: 'edit-attributes', text: 'Edit load balancer attributes', disabled: !loadBalancer },
    {
      id: 'manage-tags',
      text: 'Manage tags',
      disabled: !isElbv2,
    },
    { id: 'delete', text: 'Delete load balancer', disabled: !loadBalancer },
  ];

  const actionsMenu = (
    <ButtonDropdown
      ariaLabel={options.ariaLabel ?? 'Actions for load balancers'}
      disabled={!loadBalancer}
      items={items}
      onItemClick={({ detail }) =>
        loadBalancer && setOpen({ action: detail.id as ActionId, target: loadBalancer })
      }
    >
      Actions
    </ButtonDropdown>
  );

  let modal: ReactNode = null;
  if (open?.action === 'delete') {
    modal = (
      <DeleteLoadBalancerModal
        loadBalancer={open.target}
        onDismiss={close}
        onDeleted={options.onDeleted}
      />
    );
  } else if (open?.action === 'edit-ip-address-type') {
    modal = <EditIpAddressTypeModal loadBalancer={open.target} onDismiss={close} />;
  } else if (open?.action === 'edit-subnets') {
    modal = <EditSubnetsModal loadBalancer={open.target} onDismiss={close} />;
  } else if (open?.action === 'edit-security-groups') {
    modal = <EditSecurityGroupsModal loadBalancer={open.target} onDismiss={close} />;
  } else if (open?.action === 'edit-attributes') {
    modal =
      open.target.type === 'classic' ? (
        <EditClassicAttributesModal loadBalancer={open.target} onDismiss={close} />
      ) : (
        <EditLoadBalancerAttributesModal loadBalancer={open.target} onDismiss={close} />
      );
  } else if (open?.action === 'manage-tags') {
    modal = <LoadBalancerTagsModal loadBalancer={open.target} onDismiss={close} />;
  }
  return { actionsMenu, modal };
}
