import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { contactEndpointError } from './monitoring-format';
import { useCreateContactMethod } from './monitoring-queries';
import type { ContactMethodSummary, ContactProtocol } from './monitoring-types';

const TEXTS: Record<
  ContactProtocol,
  { header: string; label: string; placeholder: string; note: string }
> = {
  Email: {
    header: 'Add email contact',
    label: 'Email address',
    placeholder: 'name@example.com',
    note: 'Lightsail sends a verification email to the address. The emulator sends nothing, so the contact stays pending verification.',
  },
  SMS: {
    header: 'Add SMS contact',
    label: 'Mobile phone number',
    placeholder: '+15555550100',
    note: 'SMS contacts can be used for notifications at once.',
  },
};

interface ContactMethodModalProps {
  protocol: ContactProtocol;
  /** The contact of this protocol a new one replaces (a Region holds one of each). */
  current: ContactMethodSummary | undefined;
  onDismiss: () => void;
}

/** "Add email contact" / "Add SMS contact" (built without a capture). */
export function ContactMethodModal({ protocol, current, onDismiss }: ContactMethodModalProps) {
  const [endpoint, setEndpoint] = useState('');
  const [isSubmitted, setSubmitted] = useState(false);
  const createContact = useCreateContactMethod();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const texts = TEXTS[protocol];
  const value = endpoint.trim();
  const error = contactEndpointError(protocol, value);

  function confirm(): void {
    setSubmitted(true);
    if (error) return;
    createContact.mutate(
      { protocol, contactEndpoint: value },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Added the ${protocol === 'Email' ? 'email' : 'SMS'} contact ${value}.`,
          });
          onDismiss();
        },
        onError: (failure) => reportError(failure, `Failed to add the contact ${value}`),
      },
    );
  }

  return (
    <Modal
      visible
      header={texts.header}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={createContact.isPending} onClick={confirm}>
                Add contact
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <FormField label={texts.label} errorText={isSubmitted ? error : null}>
          <Input
            value={endpoint}
            placeholder={texts.placeholder}
            type={protocol === 'Email' ? 'email' : 'text'}
            onChange={({ detail }) => setEndpoint(detail.value)}
          />
        </FormField>
        <Box variant="p" color="text-body-secondary">
          {texts.note}
        </Box>
        {current && (
          <Alert type="info">
            A Region holds one {protocol === 'Email' ? 'email' : 'SMS'} contact, so this replaces{' '}
            {current.contactEndpoint}.
          </Alert>
        )}
      </SpaceBetween>
    </Modal>
  );
}
