import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
import { useForgetDevice } from '../users-groups-queries';
import type { UserDevice } from '../users-groups-types';

interface ForgetDeviceModalProps {
  poolId: string;
  userName: string;
  device: UserDevice;
  onDismiss: () => void;
  onForgotten: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function ForgetDeviceModal({
  poolId,
  userName,
  device,
  onDismiss,
  onForgotten,
}: ForgetDeviceModalProps) {
  const { notify } = useNotifications();
  const forgetDevice = useForgetDevice(poolId, userName);
  const label = device.deviceName ?? device.deviceKey;

  function confirm(): void {
    forgetDevice.mutate(device.deviceKey, {
      onSuccess: () => {
        notify({ type: 'success', content: `Device ${label} forgotten.` });
        onForgotten();
      },
    });
  }

  return (
    <FormModal
      header="Forget device?"
      saveLabel="Forget"
      saving={forgetDevice.isPending}
      error={dialogFailure(forgetDevice.error, 'Failed to forget device')}
      onSave={confirm}
      onDismiss={onDismiss}
    >
      Forget <b>{label}</b>? The refresh tokens of the device stop working, and the user has to sign
      in on it again.
    </FormModal>
  );
}
