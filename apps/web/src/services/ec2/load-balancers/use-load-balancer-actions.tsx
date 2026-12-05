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

type ActionId = 'edit-security-groups' | 'edit-attributes' | 'manage-tags' | 'delete';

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
  const [open, setOpen] = useState<ActionId | null>(null);
  const close = () => setOpen(null);
  // Classic's RemoveTags is a stub on the emulator, so its tags cannot be managed
  const items: ButtonDropdownProps.Item[] = [
    {
      id: 'edit-security-groups',
      text: 'Edit security groups',
      disabled: !loadBalancer || !canEditSecurityGroups(loadBalancer),
    },
    { id: 'edit-attributes', text: 'Edit load balancer attributes', disabled: !loadBalancer },
    {
      id: 'manage-tags',
      text: 'Manage tags',
      disabled: !loadBalancer || loadBalancer.type === 'classic',
    },
    { id: 'delete', text: 'Delete load balancer', disabled: !loadBalancer },
  ];

  const actionsMenu = (
    <ButtonDropdown
      ariaLabel={options.ariaLabel ?? 'Actions for load balancers'}
      disabled={!loadBalancer}
      items={items}
      onItemClick={({ detail }) => setOpen(detail.id as ActionId)}
    >
      Actions
    </ButtonDropdown>
  );

  let modal: ReactNode = null;
  if (loadBalancer && open === 'delete') {
    modal = (
      <DeleteLoadBalancerModal
        loadBalancer={loadBalancer}
        onDismiss={close}
        onDeleted={options.onDeleted}
      />
    );
  } else if (loadBalancer && open === 'edit-security-groups') {
    modal = <EditSecurityGroupsModal loadBalancer={loadBalancer} onDismiss={close} />;
  } else if (loadBalancer && open === 'edit-attributes') {
    modal =
      loadBalancer.type === 'classic' ? (
        <EditClassicAttributesModal loadBalancer={loadBalancer} onDismiss={close} />
      ) : (
        <EditLoadBalancerAttributesModal loadBalancer={loadBalancer} onDismiss={close} />
      );
  } else if (loadBalancer && open === 'manage-tags') {
    modal = <LoadBalancerTagsModal loadBalancer={loadBalancer} onDismiss={close} />;
  }
  return { actionsMenu, modal };
}
