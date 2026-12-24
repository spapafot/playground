import type { NavigateFunction } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import type { ResourceAction } from '../components/ResourceActions';
import { encryptionControlPaths } from '../vpc-paths';
import {
  MODIFY_ENCRYPTION_CONTROL_SEGMENT,
  MODIFY_ENCRYPTION_CONTROL_TITLE,
} from './encryption-control-display';
import type { EncryptionControlDetail } from './encryption-controls-api';
import { useDeleteEncryptionControl } from './encryption-controls-queries';

interface DeleteEncryptionControlModalProps {
  control: EncryptionControlDetail;
  onDismiss: () => void;
  onDeleted?: () => void;
}

function DeleteEncryptionControlModal({
  control,
  onDismiss,
  onDeleted,
}: DeleteEncryptionControlModalProps) {
  return (
    <DeleteResourceModal
      resourceType="encryption control"
      name={control.encryptionControlId}
      deletion={useDeleteEncryptionControl()}
      variables={control.encryptionControlId}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      {`The VPC ${control.vpcId ?? ''} is no longer monitored, and unencrypted traffic is allowed.`}
    </DeleteResourceModal>
  );
}

export function encryptionControlActions(
  navigate: NavigateFunction,
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<EncryptionControlDetail>> {
  return [
    {
      id: 'modify',
      text: MODIFY_ENCRYPTION_CONTROL_TITLE,
      onSelect: ({ encryptionControlId }) =>
        void navigate(
          encryptionControlPaths.subpage(encryptionControlId, MODIFY_ENCRYPTION_CONTROL_SEGMENT),
        ),
    },
    {
      id: 'delete',
      text: 'Delete encryption control',
      renderDialog: (control, close) => (
        <DeleteEncryptionControlModal control={control} onDismiss={close} onDeleted={onDeleted} />
      ),
    },
  ];
}
