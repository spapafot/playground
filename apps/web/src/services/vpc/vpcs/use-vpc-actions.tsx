import type { ButtonDropdownProps } from '@cloudscape-design/components/button-dropdown';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { VpcManageTagsModal } from '../components/VpcManageTagsModal';
import {
  encryptionControlPaths,
  transitGatewayAttachmentPaths,
  VPC_SEARCH_PARAMS,
  vpcPaths,
} from '../vpc-paths';
import { CREATE_DEFAULT_VPC_TITLE, CreateDefaultVpcDialog } from './CreateDefaultVpcDialog';
import { DeleteVpcModal } from './DeleteVpcModal';
import { DEFAULT_VPC_DELETE_REASON } from './vpc-display';
import type { VpcSummary } from './vpcs-types';

/** The open dialog with its own VPC: the refreshed list drops a deleted row before the dialog ends. */
type OpenVpcModal = { kind: 'create-default' } | { kind: 'tags' | 'delete'; vpc: VpcSummary };

const ACTION_IDS = {
  create: 'create',
  createDefault: 'create-default',
  editSettings: 'edit-settings',
  editCidrs: 'edit-cidrs',
  createFlowLog: 'create-flow-log',
  attach: 'attach',
  attachInternetGateway: 'attach-internet-gateway',
  attachTransitGateway: 'attach-transit-gateway',
  attachVirtualPrivateGateway: 'attach-virtual-private-gateway',
  createEncryptionControl: 'create-encryption-control',
  manageTags: 'manage-tags',
  delete: 'delete',
} as const;

interface VpcActionsOptions {
  /** The selected VPC (list) or the page's VPC (details); undefined disables the items. */
  vpc: VpcSummary | undefined;
  /**
   * Whether the Region has a default VPC, undefined while the list loads. The list passes it
   * for its "Create VPC" and "Create default VPC"; the details page leaves both out.
   */
  creation?: { hasDefaultVpc: boolean | undefined };
  onDeleted: () => void;
}

interface VpcActions {
  items: ButtonDropdownProps.ItemOrGroup[];
  onItemClick: (id: string) => void;
  /** The open modal, if any; render it next to the menu. */
  modal: ReactNode;
}

/**
 * The VPC Actions menu, in the console's order with the items Playground builds: Create VPC,
 * Create default VPC, Create flow log, Edit VPC settings, Edit CIDRs, Attach > Internet
 * gateway, Transit gateway and Virtual private gateway, Create encryption control, Manage tags, Delete VPC.
 */
export function useVpcActions({ vpc, creation, onDeleted }: VpcActionsOptions): VpcActions {
  const navigate = useNavigate();
  const [openModal, setOpenModal] = useState<OpenVpcModal | null>(null);
  const noVpc = vpc === undefined;

  const items: ButtonDropdownProps.ItemOrGroup[] = [
    ...(creation
      ? [
          { id: ACTION_IDS.create, text: 'Create VPC' },
          {
            id: ACTION_IDS.createDefault,
            text: CREATE_DEFAULT_VPC_TITLE,
            disabled: creation.hasDefaultVpc !== false,
            disabledReason: creation.hasDefaultVpc
              ? 'This Region already has a default VPC.'
              : undefined,
          },
        ]
      : []),
    { id: ACTION_IDS.createFlowLog, text: 'Create flow log', disabled: noVpc },
    { id: ACTION_IDS.editSettings, text: 'Edit VPC settings', disabled: noVpc },
    { id: ACTION_IDS.editCidrs, text: 'Edit CIDRs', disabled: noVpc },
    {
      id: ACTION_IDS.attach,
      text: 'Attach',
      disabled: noVpc,
      items: [
        { id: ACTION_IDS.attachInternetGateway, text: 'Internet gateway', disabled: noVpc },
        { id: ACTION_IDS.attachTransitGateway, text: 'Transit gateway', disabled: noVpc },
        {
          id: ACTION_IDS.attachVirtualPrivateGateway,
          text: 'Virtual private gateway',
          disabled: noVpc,
        },
      ],
    },
    {
      id: ACTION_IDS.createEncryptionControl,
      text: 'Create encryption control',
      disabled: noVpc || vpc.encryptionControl !== null,
      disabledReason: vpc?.encryptionControl
        ? 'This VPC already has an encryption control.'
        : undefined,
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
    if (id === ACTION_IDS.createDefault) {
      setOpenModal({ kind: 'create-default' });
      return;
    }
    if (!vpc) return;
    if (id === ACTION_IDS.createFlowLog) navigate(vpcPaths.createFlowLog([vpc.vpcId]));
    if (id === ACTION_IDS.editSettings) navigate(vpcPaths.editVpcSettings(vpc.vpcId));
    if (id === ACTION_IDS.editCidrs) navigate(vpcPaths.editVpcCidrs(vpc.vpcId));
    if (id === ACTION_IDS.attachInternetGateway) {
      navigate(vpcPaths.attachVpcInternetGateway(vpc.vpcId));
    }
    if (id === ACTION_IDS.attachTransitGateway) {
      navigate(transitGatewayAttachmentPaths.create({ [VPC_SEARCH_PARAMS.vpcId]: vpc.vpcId }));
    }
    if (id === ACTION_IDS.attachVirtualPrivateGateway) {
      navigate(vpcPaths.attachVpcVirtualPrivateGateway(vpc.vpcId));
    }
    if (id === ACTION_IDS.createEncryptionControl) {
      navigate(encryptionControlPaths.create({ [VPC_SEARCH_PARAMS.vpcId]: vpc.vpcId }));
    }
    if (id === ACTION_IDS.manageTags) setOpenModal({ kind: 'tags', vpc });
    if (id === ACTION_IDS.delete && !vpc.isDefault) setOpenModal({ kind: 'delete', vpc });
  }

  const close = () => setOpenModal(null);
  let modal: ReactNode = null;
  if (openModal?.kind === 'create-default') {
    modal = <CreateDefaultVpcDialog onDismiss={close} />;
  }
  if (openModal?.kind === 'tags') {
    modal = (
      <VpcManageTagsModal
        resourceId={openModal.vpc.vpcId}
        tags={openModal.vpc.tags}
        invalidates={['vpcs']}
        onDismiss={close}
      />
    );
  }
  if (openModal?.kind === 'delete') {
    modal = (
      <DeleteVpcModal
        vpc={openModal.vpc}
        onDismiss={close}
        onDeleted={() => {
          close();
          onDeleted();
        }}
      />
    );
  }

  return { items, onItemClick, modal };
}
