import type { ButtonDropdownProps } from '@cloudscape-design/components/button-dropdown';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { VpcManageTagsModal } from '../components/VpcManageTagsModal';
import { vpcPaths } from '../vpc-paths';
import { DeleteSubnetsModal } from './DeleteSubnetsModal';
import type { SubnetSummary } from './subnet-types';

/** Playground's own refusal (docs/screens/vpc.md, "Default VPC protected"). */
export const DEFAULT_SUBNET_REASON = 'Playground does not delete default subnets.';
const SINGLE_SELECTION_REASON = 'Select one subnet.';

type SubnetModal = 'tags' | 'delete' | null;

interface SubnetActionsOptions {
  /** The selected subnets; Delete subnet takes several, the other items exactly one. */
  subnets: readonly SubnetSummary[];
  onDeleted: (subnetIds: string[]) => void;
}

interface SubnetActions {
  items: ButtonDropdownProps.Item[];
  onItemClick: (id: string) => void;
  modals: ReactNode;
}

/**
 * The subnet items of the Actions menu, shared by the list and the details page: "Edit subnet
 * settings", "Replace route table", "Manage tags" and "Delete subnet", with their dialogs.
 */
export function useSubnetActions({ subnets, onDeleted }: SubnetActionsOptions): SubnetActions {
  const navigate = useNavigate();
  const [modal, setModal] = useState<SubnetModal>(null);
  const single = subnets.length === 1 ? subnets[0] : undefined;
  const hasDefaultSubnet = subnets.some((subnet) => subnet.defaultForAz);
  const singleReason = subnets.length > 1 ? SINGLE_SELECTION_REASON : undefined;

  const items: ButtonDropdownProps.Item[] = [
    {
      id: 'edit-settings',
      text: 'Edit subnet settings',
      disabled: !single,
      disabledReason: singleReason,
    },
    {
      id: 'replace-route-table',
      text: 'Replace route table',
      disabled: !single,
      disabledReason: singleReason,
    },
    { id: 'tags', text: 'Manage tags', disabled: !single, disabledReason: singleReason },
    {
      id: 'delete',
      text: 'Delete subnet',
      disabled: subnets.length === 0 || hasDefaultSubnet,
      disabledReason: hasDefaultSubnet ? DEFAULT_SUBNET_REASON : undefined,
    },
  ];

  function onItemClick(id: string): void {
    if (id === 'edit-settings' && single) navigate(vpcPaths.editSubnetSettings(single.subnetId));
    if (id === 'replace-route-table' && single) {
      navigate(vpcPaths.editSubnetRouteTable(single.subnetId));
    }
    if (id === 'tags' && single) setModal('tags');
    if (id === 'delete' && subnets.length > 0 && !hasDefaultSubnet) setModal('delete');
  }

  const modals = (
    <>
      {modal === 'tags' && single && (
        <VpcManageTagsModal
          resourceId={single.subnetId}
          tags={single.tags}
          invalidates={['subnets', 'route-tables', 'vpcs']}
          onDismiss={() => setModal(null)}
        />
      )}
      {modal === 'delete' && subnets.length > 0 && (
        <DeleteSubnetsModal
          subnets={subnets}
          onDismiss={() => setModal(null)}
          onDeleted={onDeleted}
        />
      )}
    </>
  );

  return { items, onItemClick, modals };
}
