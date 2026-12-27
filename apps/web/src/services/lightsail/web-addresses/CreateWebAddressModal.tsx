import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useSubmitOnce } from '../components/use-submit-once';
import {
  toWebAddress,
  WEB_ADDRESS_DOMAIN,
  WEB_ADDRESS_NAME_RULES,
  webAddressNameError,
} from './web-address-rules';
import { useCheckWebAddress, useCreateWebAddress } from './web-addresses-queries';

interface CreateWebAddressModalProps {
  /** The web address that the new one is a child of. */
  parentName?: string;
  onDismiss: () => void;
}

/** "Create web address" and "Create child web address" (built without a capture). */
export function CreateWebAddressModal({ parentName, onDismiss }: CreateWebAddressModalProps) {
  const [typedName, setTypedName] = useState('');
  const [isSubmitted, setSubmitted] = useState(false);
  const check = useCheckWebAddress();
  const create = useCreateWebAddress();
  const submitOnce = useSubmitOnce(create);
  const { notify } = useNotifications();
  const title = parentName ? 'Create child web address' : 'Create web address';
  const suffix = parentName ? `.${toWebAddress(parentName)}` : `.${WEB_ADDRESS_DOMAIN}`;
  const ownName = typedName.trim();
  const name = parentName && ownName ? `${ownName}.${parentName}` : ownName;
  const nameError =
    parentName && ownName.includes('.')
      ? 'Leave out the period: a child has one part.'
      : webAddressNameError(name);

  function changeName(value: string): void {
    setTypedName(value);
    check.reset();
  }

  function checkAvailability(): void {
    setSubmitted(true);
    if (!nameError) check.mutate(name);
  }

  function submit(): void {
    setSubmitted(true);
    if (nameError) return;
    submitOnce(
      { name, needsParent: parentName !== undefined },
      {
        onSuccess: ({ webAddress }) => {
          notify({ type: 'success', content: `Created the web address ${webAddress}.` });
          onDismiss();
        },
      },
    );
  }

  function renderAvailability() {
    if (check.error) {
      return <StatusIndicator type="error">{check.error.message}</StatusIndicator>;
    }
    if (!check.data) return null;
    const webAddress = toWebAddress(check.data.name);
    return check.data.isAvailable ? (
      <StatusIndicator type="success">{webAddress} is available.</StatusIndicator>
    ) : (
      <StatusIndicator type="error">
        {webAddress} isn&apos;t available. Choose another name.
      </StatusIndicator>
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
        <FormField
          label="Web address name"
          constraintText={WEB_ADDRESS_NAME_RULES}
          errorText={isSubmitted ? nameError : null}
          secondaryControl={
            <Button loading={check.isPending} onClick={checkAvailability}>
              Check availability
            </Button>
          }
        >
          <Input
            value={typedName}
            ariaLabel="Web address name"
            placeholder={parentName ? 'blog' : 'mysite'}
            autoComplete={false}
            onChange={({ detail }) => changeName(detail.value)}
          />
        </FormField>
        <Box>
          Web address: <strong>{`${ownName || (parentName ? 'blog' : 'mysite')}${suffix}`}</strong>
        </Box>
        <div role="status">{renderAvailability()}</div>
      </SpaceBetween>
    </FormModal>
  );
}
