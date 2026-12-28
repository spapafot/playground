import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useSubmitOnce } from '../components/use-submit-once';
import { newWebAddressName, toWebAddress, WEB_ADDRESS_DOMAIN } from './web-address-rules';
import { WebAddressNameField } from './WebAddressNameField';
import { useCreateWebAddress } from './web-addresses-queries';

interface CreateWebAddressModalProps {
  /** The web address that the new one is a child of. */
  parentName?: string;
  onCreated?: (name: string) => void;
  onDismiss: () => void;
}

/** "Create web address", and "Create child web address" (built without a capture). */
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
          {parentName ? (
            `A child web address works like any other: you attach it to a distribution by itself, also when ${toWebAddress(parentName)} is attached to another one.`
          ) : (
            <>
              Web addresses are subdomains of <strong>{WEB_ADDRESS_DOMAIN}</strong> that are
              automatically configured for HTTPS traffic.
            </>
          )}
        </Box>
        <WebAddressNameField
          value={typedName}
          onChange={setTypedName}
          parentName={parentName}
          showError={isSubmitted}
        />
        <Container header={<Header variant="h3">Next steps</Header>}>
          <Box variant="p">
            You will need to attach your web address to a resource after you create it. On AWS, a
            web address with an unattached status for more than 24 hours costs $1 USD/month. The
            emulator bills nothing.
          </Box>
          <Box variant="p">
            HTTPS is configured the first time you attach the web address to a resource.
          </Box>
        </Container>
      </SpaceBetween>
    </FormModal>
  );
}
