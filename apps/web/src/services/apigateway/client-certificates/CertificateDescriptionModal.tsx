import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { useNotifications, useReportError } from '../../../shell/notifications';
import type { ClientCertificateDetail } from './client-certificates-types';

const MAX_DESCRIPTION_LENGTH = 1024;

interface CertificateDescriptionModalProps {
  /** "Generate certificate" or "Edit certificate". */
  header: string;
  submitLabel: string;
  initialDescription: string;
  mutation: UseMutationResult<ClientCertificateDetail, ApiError, string>;
  successMessage: (certificate: ClientCertificateDetail) => string;
  failureMessage: string;
  onDone: (certificate: ClientCertificateDetail) => void;
  onDismiss: () => void;
}

/** Built without a capture: the one field a certificate has, for Generate and Edit. */
export function CertificateDescriptionModal({
  header,
  submitLabel,
  initialDescription,
  mutation,
  successMessage,
  failureMessage,
  onDone,
  onDismiss,
}: CertificateDescriptionModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [description, setDescription] = useState(initialDescription);
  const error =
    description.length > MAX_DESCRIPTION_LENGTH
      ? `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
      : undefined;

  function save(): void {
    if (error) return;
    mutation.mutate(description, {
      onSuccess: (certificate) => {
        notify({ type: 'success', content: successMessage(certificate) });
        onDone(certificate);
      },
      onError: (failure) => reportError(failure, failureMessage),
    });
  }

  return (
    <Modal
      visible
      header={header}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={mutation.isPending} onClick={save}>
              {submitLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <FormField
        label={
          <>
            Description - <i>optional</i>
          </>
        }
        errorText={error}
      >
        <Textarea
          value={description}
          ariaLabel="Description"
          onChange={({ detail }) => setDescription(detail.value)}
        />
      </FormField>
    </Modal>
  );
}
