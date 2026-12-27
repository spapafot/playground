import FormField from '@cloudscape-design/components/form-field';
import Textarea from '@cloudscape-design/components/textarea';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import type { ApiError } from '../../../api/client';
import { useFormFlash } from '../../../shell/use-form-flash';
import type { ClientCertificateDetail } from './client-certificates-types';

const MAX_DESCRIPTION_LENGTH = 1024;

interface CertificateDescriptionModalProps {
  /** "Generate certificate" or "Edit certificate". */
  header: string;
  submitLabel: string;
  /** Left out for a new certificate, which needs no description. */
  initialDescription?: string;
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
  const flash = useFormFlash('apigateway-client-certificates-certificate-description-modal');
  // The certificate can be read again while the dialog is open
  const [opened] = useState(initialDescription);
  const [description, setDescription] = useState(opened ?? '');
  const error =
    description.length > MAX_DESCRIPTION_LENGTH
      ? `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
      : undefined;

  function save(): void {
    if (error) return;
    if (description === opened) {
      onDismiss();
      return;
    }
    mutation.mutate(description, {
      onSuccess: (certificate) => {
        flash.reportSuccess(successMessage(certificate));
        onDone(certificate);
      },
    });
  }

  return (
    <FormModal
      header={header}
      saveLabel={submitLabel}
      saving={mutation.isPending}
      error={dialogFailure(mutation.error, failureMessage)}
      onSave={save}
      onDismiss={onDismiss}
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
    </FormModal>
  );
}
