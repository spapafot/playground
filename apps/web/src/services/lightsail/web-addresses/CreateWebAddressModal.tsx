import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useSubmitOnce } from '../components/use-submit-once';
import { newWebAddressName, toWebAddress } from './web-address-rules';
import { WebAddressNameField } from './WebAddressNameField';
import { useCreateWebAddress } from './web-addresses-queries';

interface CreateWebAddressModalProps {
  /** The web address that the new one is a child of. */
  parentName?: string;
  onCreated?: (name: string) => void;
  onDismiss: () => void;
}

/** "Create web address" and "Create child web address" (built without a capture). */
export function CreateWebAddressModal({
  parentName,
  onCreated,
  onDismiss,
}: CreateWebAddressModalProps) {
  const [typedName, setTypedName] = useState('');
  const [isSubmitted, setSubmitted] = useState(false);
  const create = useCreateWebAddress();
  const submitOnce = useSubmitOnce(create);
  const { notify } = useNotifications();
  const title = parentName ? 'Create child web address' : 'Create web address';
  const { name, error } = newWebAddressName(typedName, parentName);

  function submit(): void {
    setSubmitted(true);
    if (error) return;
    submitOnce(
      { name, needsParent: parentName !== undefined },
      {
        onSuccess: ({ webAddress }) => {
          notify({ type: 'success', content: `Created the web address ${webAddress}.` });
          onCreated?.(name);
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header={title}
      saveLabel={title}
      saving={create.isPending}
      error={dialogFailure(create.error, 'Failed to create the web address')}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          {parentName
            ? `A child web address works like any other: you attach it to a distribution by itself, also when ${toWebAddress(parentName)} is attached to another one.`
            : 'A web address is configured for HTTPS and needs no domain of your own. Attach it to a distribution after it is created.'}
        </Box>
        <WebAddressNameField
          value={typedName}
          onChange={setTypedName}
          parentName={parentName}
          showError={isSubmitted}
        />
      </SpaceBetween>
    </FormModal>
  );
}
