import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useState } from 'react';

import { EMPTY_VALUE } from '../../config';
import type { FailureMessage } from '../../shell/notifications';
import { useNotifications } from '../../shell/notifications';
import { DialogError } from '../../components/DialogError';
import { LoadingState } from '../../components/LoadingState';
import { RouterLink } from '../../components/RouterLink';
import { TypedConfirmationModal } from '../../components/TypedConfirmationModal';
import { acmPaths } from './acm-paths';
import { type DeletionOutcome, useCertificateUsers, useDeleteCertificates } from './acm-queries';
import { AssociatedResource } from './AssociatedResource';

export interface CertificateToDelete {
  id: string;
  domainName: string;
  /** What the page knew when the dialog opened; the dialog asks again. */
  isInUse: boolean;
}

interface DeleteCertificatesModalProps {
  /** Keep them in the state that opens the dialog: the refreshed list drops the deleted rows. */
  certificates: readonly CertificateToDelete[];
  title: string;
  onDismiss: () => void;
  onDeleted?: () => void;
}

function CertificateName({ certificate }: { certificate: CertificateToDelete }) {
  return (
    <>
      {certificate.domainName || EMPTY_VALUE} (
      <RouterLink href={acmPaths.certificate(certificate.id)}>{certificate.id}</RouterLink>)
    </>
  );
}

function failureMessage({ failures }: DeletionOutcome): FailureMessage | undefined {
  if (failures.length === 0) return undefined;
  return {
    type: 'error',
    header: `Failed to delete ${failures.length === 1 ? 'the certificate' : `${failures.length} certificates`}`,
    content: failures.map(({ error }) => error.message).join(' '),
  };
}

function deletedMessage(certificateIds: readonly string[]): string {
  return certificateIds.length === 1
    ? `Certificate ${certificateIds[0] ?? ''} was deleted.`
    : `${certificateIds.length} certificates were deleted.`;
}

function BlockedDialog({
  title,
  onDismiss,
  children,
}: {
  title: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  return (
    <Modal
      visible
      header={title}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" disabled>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {children}
    </Modal>
  );
}

/** ACM refuses to delete a certificate that something uses, so the dialog says what it is. */
export function DeleteCertificatesModal({
  certificates,
  title,
  onDismiss,
  onDeleted,
}: DeleteCertificatesModalProps) {
  const { notify } = useNotifications();
  const deletion = useDeleteCertificates();
  // After a failure only the certificates that are still there stay in the dialog
  const [remaining, setRemaining] = useState(certificates);
  const failedIds = new Set(deletion.data?.failures.map(({ certificateId }) => certificateId));
  const usersById = useCertificateUsers(
    remaining.filter(({ id, isInUse }) => isInUse || failedIds.has(id)).map(({ id }) => id),
  );
  const inUse = remaining.filter(({ id }) => (usersById.get(id)?.length ?? 0) > 0);
  const isChecking = remaining.some(({ id, isInUse }) => isInUse && !usersById.has(id));
  const failure = deletion.data && failureMessage(deletion.data);

  function confirm(): void {
    deletion.mutate(
      remaining.map(({ id }) => id),
      {
        onSuccess: ({ deletedIds, failures }) => {
          if (deletedIds.length > 0) {
            notify({ type: 'success', content: deletedMessage(deletedIds) });
          }
          if (failures.length > 0) {
            setRemaining((current) => current.filter(({ id }) => !deletedIds.includes(id)));
            return;
          }
          onDeleted?.();
          onDismiss();
        },
      },
    );
  }

  if (isChecking) {
    return (
      <BlockedDialog title={title} onDismiss={onDismiss}>
        <LoadingState text="Checking what uses the certificate" />
      </BlockedDialog>
    );
  }

  if (inUse.length > 0) {
    return (
      <BlockedDialog title={title} onDismiss={onDismiss}>
        <Alert type="error" header="Certificate in use">
          {inUse.length} of the {remaining.length} selected certificates to delete{' '}
          {inUse.length === 1 ? 'is' : 'are'} in use (associated with other AWS resources) and
          cannot be deleted. Disassociate the {inUse.length === 1 ? 'certificate' : 'certificates'}{' '}
          below from each of {inUse.length === 1 ? 'its' : 'their'} associated resources and try
          again.
          <ul>
            {inUse.map((certificate) => (
              <li key={certificate.id}>
                <CertificateName certificate={certificate} />
                <ul aria-label={`Resources that use ${certificate.id}`}>
                  {usersById.get(certificate.id)?.map((arn) => (
                    <li key={arn}>
                      <AssociatedResource arn={arn} />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </Alert>
      </BlockedDialog>
    );
  }

  return (
    <TypedConfirmationModal
      visible
      title={title}
      confirmationText="delete"
      fieldLabel='To confirm deletion, type "delete" in the field below.'
      confirmLabel="Delete"
      loading={deletion.isPending}
      onConfirm={confirm}
      // Only this dialog reports which of the certificates could not be deleted
      onDismiss={() => {
        if (!deletion.isPending) onDismiss();
      }}
    >
      Delete the following certificates permanently? This action cannot be undone.
      <ul>
        {remaining.map((certificate) => (
          <li key={certificate.id}>
            <CertificateName certificate={certificate} />
          </li>
        ))}
      </ul>
      {failure && <DialogError error={failure} />}
    </TypedConfirmationModal>
  );
}
