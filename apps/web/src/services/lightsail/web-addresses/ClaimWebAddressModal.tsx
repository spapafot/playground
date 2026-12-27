import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useSubmitOnce } from '../components/use-submit-once';
import { useCreateWebAddress } from './web-addresses-queries';
import type { WebAddressSummary } from './web-addresses-types';

interface ClaimWebAddressModalProps {
  webAddress: WebAddressSummary;
  onDismiss: () => void;
}

/** "Claim this web address" (built without a capture): creates the held parent of a child. */
export function ClaimWebAddressModal({ webAddress, onDismiss }: ClaimWebAddressModalProps) {
  const create = useCreateWebAddress();
  const submitOnce = useSubmitOnce(create);
  const { notify } = useNotifications();

  function claim(): void {
    submitOnce(
      { name: webAddress.name, needsParent: false },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Claimed the web address ${webAddress.webAddress}.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Claim this web address"
      saveLabel="Claim web address"
      saving={create.isPending}
      error={dialogFailure(create.error, 'Failed to claim the web address')}
      onSave={claim}
      onDismiss={onDismiss}
    >
      Lightsail holds <strong>{webAddress.webAddress}</strong> for you because you created a child
      web address under it. Claim it to attach it to a distribution.
    </FormModal>
  );
}
