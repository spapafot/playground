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

/** The items that open a page about one subnet, in the captured order. */
const PAGE_ACTIONS: ReadonlyArray<{ id: string; text: string; path: (id: string) => string }> = [
  { id: 'edit-settings', text: 'Edit subnet settings', path: vpcPaths.editSubnetSettings },
  { id: 'edit-ipv6-cidrs', text: 'Edit IPv6 CIDRs', path: vpcPaths.editSubnetIpv6Cidrs },
  { id: 'replace-network-acl', text: 'Replace network ACL', path: vpcPaths.editSubnetNetworkAcl },
  { id: 'replace-route-table', text: 'Replace route table', path: vpcPaths.editSubnetRouteTable },
  {
    id: 'edit-cidr-reservations',
    text: 'Edit CIDR reservations',
    path: vpcPaths.editCidrReservations,
  },
];

/** An open dialog and the subnets it was opened for, whatever the list shows meanwhile. */
type OpenDialog =
  { kind: 'tags'; subnet: SubnetSummary } | { kind: 'delete'; subnets: readonly SubnetSummary[] };

interface SubnetActionsOptions {
  /** The selected subnets; Create flow log and Delete subnet take several, the rest one. */
  subnets: readonly SubnetSummary[];
  onDeleted: (subnetIds: string[]) => void;
}

interface SubnetActions {
  items: ButtonDropdownProps.Item[];
  onItemClick: (id: string) => void;
  modals: ReactNode;
}

/** The subnet items of the Actions menu, shared by the list and the details page. */
export function useSubnetActions({ subnets, onDeleted }: SubnetActionsOptions): SubnetActions {
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const single = subnets.length === 1 ? subnets[0] : undefined;
  const hasDefaultSubnet = subnets.some((subnet) => subnet.defaultForAz);
  const singleItemProps = {
    disabled: !single,
    disabledReason: subnets.length > 1 ? SINGLE_SELECTION_REASON : undefined,
  };

  const items: ButtonDropdownProps.Item[] = [
    { id: 'create-flow-log', text: 'Create flow log', disabled: subnets.length === 0 },
    ...PAGE_ACTIONS.map(({ id, text }) => ({ id, text, ...singleItemProps })),
    { id: 'tags', text: 'Manage tags', ...singleItemProps },
    {
      id: 'delete',
      text: 'Delete subnet',
      disabled: subnets.length === 0 || hasDefaultSubnet,
      disabledReason: hasDefaultSubnet ? DEFAULT_SUBNET_REASON : undefined,
    },
  ];

  function onItemClick(id: string): void {
    const page = PAGE_ACTIONS.find((action) => action.id === id);
    if (page && single) navigate(page.path(single.subnetId));
    if (id === 'create-flow-log' && subnets.length > 0) {
      navigate(vpcPaths.createFlowLog(subnets.map((subnet) => subnet.subnetId)));
    }
    if (id === 'tags' && single) setDialog({ kind: 'tags', subnet: single });
    if (id === 'delete' && subnets.length > 0 && !hasDefaultSubnet) {
      setDialog({ kind: 'delete', subnets });
    }
  }

  const modals = (
    <>
      {dialog?.kind === 'tags' && (
        <VpcManageTagsModal
          resourceId={dialog.subnet.subnetId}
          tags={dialog.subnet.tags}
          invalidates={['subnets', 'route-tables', 'vpcs']}
          onDismiss={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteSubnetsModal
          subnets={dialog.subnets}
          onDismiss={() => setDialog(null)}
          onDeleted={onDeleted}
        />
      )}
    </>
  );

  return { items, onItemClick, modals };
}
