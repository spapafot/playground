import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { saveFailure } from '../../../api/use-loaded-state';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useOpenedAttachment } from './use-opened-attachment';
import { toWebAddress } from './web-address-rules';
import { useDetachWebAddress } from './web-addresses-queries';
import type { WebAddressSummary } from './web-addresses-types';

interface DetachWebAddressModalProps {
  webAddresses: WebAddressSummary[];
  name: string;
  onDismiss: () => void;
}

/** "Detach" of a web address (built without a capture). */
export function DetachWebAddressModal({
  webAddresses,
  name,
  onDismiss,
}: DetachWebAddressModalProps) {
  const opened = useOpenedAttachment(webAddresses, name);
  const detach = useDetachWebAddress();
  const { notify } = useNotifications();
  const webAddress = toWebAddress(name);
  const { resource } = opened;

  function confirm(): void {
    detach.mutate(
      { name, loaded: { resourceArn: resource?.arn ?? null } },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Detaching ${webAddress} from ${resource?.name ?? 'its distribution'}.`,
          });
          onDismiss();
        },
        onError: (error) => opened.reloadAfter(error),
      },
    );
  }

  return (
    <FormModal
      header="Detach web address"
      saveLabel="Detach"
      saveDisabled={!resource}
      saving={detach.isPending}
      error={saveFailure(detach.error, 'Failed to detach the web address')}
      onSave={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        {resource && (
          <Box variant="p">
            {`${resource.name} stops answering on ${webAddress} and keeps its default domain. The web address stays yours, so you can attach it again.`}
          </Box>
        )}
        {opened.hasChanged && (
          <Alert type="warning" header="The attachment changed since you opened this page">
            Nothing was detached.{' '}
            {resource
              ? `Detaching again takes it away from ${resource.name}.`
              : 'It is not attached to a distribution now.'}
          </Alert>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
