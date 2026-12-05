import type { ButtonDropdownProps } from '@cloudscape-design/components/button-dropdown';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { VpcManageTagsModal } from '../components/VpcManageTagsModal';
import { vpcPaths } from '../vpc-paths';
import { DeleteVpcModal } from './DeleteVpcModal';
import { DEFAULT_VPC_DELETE_REASON } from './vpc-display';
import type { VpcSummary } from './vpcs-types';

type VpcModal = 'tags' | 'delete' | null;

const ACTION_IDS = {
  create: 'create',
  editSettings: 'edit-settings',
  attach: 'attach',
  attachInternetGateway: 'attach-internet-gateway',
  manageTags: 'manage-tags',
  delete: 'delete',
} as const;

interface VpcActionsOptions {
  /** The selected VPC (list) or the page's VPC (details); undefined disables the items. */
  vpc: VpcSummary | undefined;
  /** The list shows "Create VPC" first; the details page leaves it out. */
  includeCreate: boolean;
  onDeleted: () => void;
}

interface VpcActions {
  items: ButtonDropdownProps.ItemOrGroup[];
  onItemClick: (id: string) => void;
  /** For the Tags tab's own "Manage tags" button. */
  openManageTags: () => void;
  /** The open modal, if any; render it next to the menu. */
  modal: ReactNode;
}

/**
 * The VPC Actions menu, in the console's order with the items Playground builds: Create VPC,
 * Edit VPC settings, Attach > Internet gateway, Manage tags, Delete VPC.
 */
export function useVpcActions({ vpc, includeCreate, onDeleted }: VpcActionsOptions): VpcActions {
  const navigate = useNavigate();
  const [openModal, setOpenModal] = useState<VpcModal>(null);
  const noVpc = vpc === undefined;

  const items: ButtonDropdownProps.ItemOrGroup[] = [
    ...(includeCreate ? [{ id: ACTION_IDS.create, text: 'Create VPC' }] : []),
    { id: ACTION_IDS.editSettings, text: 'Edit VPC settings', disabled: noVpc },
    {
      id: ACTION_IDS.attach,
      text: 'Attach',
      disabled: noVpc,
      items: [{ id: ACTION_IDS.attachInternetGateway, text: 'Internet gateway', disabled: noVpc }],
    },
    { id: ACTION_IDS.manageTags, text: 'Manage tags', disabled: noVpc },
    {
      id: ACTION_IDS.delete,
      text: 'Delete VPC',
      disabled: noVpc || vpc.isDefault,
      disabledReason: vpc?.isDefault ? DEFAULT_VPC_DELETE_REASON : undefined,
    },
  ];

  function onItemClick(id: string): void {
    if (id === ACTION_IDS.create) {
      navigate(vpcPaths.createVpc());
      return;
    }
    if (!vpc) return;
    if (id === ACTION_IDS.editSettings) navigate(vpcPaths.editVpcSettings(vpc.vpcId));
    if (id === ACTION_IDS.attachInternetGateway) {
      navigate(vpcPaths.attachVpcInternetGateway(vpc.vpcId));
    }
    if (id === ACTION_IDS.manageTags) setOpenModal('tags');
    if (id === ACTION_IDS.delete && !vpc.isDefault) setOpenModal('delete');
  }

  const close = () => setOpenModal(null);
  let modal: ReactNode = null;
  if (vpc && openModal === 'tags') {
    modal = (
      <VpcManageTagsModal
        resourceId={vpc.vpcId}
        tags={vpc.tags}
        invalidates={['vpcs']}
        onDismiss={close}
      />
    );
  }
  if (vpc && openModal === 'delete') {
    modal = (
      <DeleteVpcModal
        vpc={vpc}
        onDismiss={close}
        onDeleted={() => {
          close();
          onDeleted();
        }}
      />
    );
  }

  return { items, onItemClick, openManageTags: () => setOpenModal('tags'), modal };
}
