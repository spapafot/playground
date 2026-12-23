import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useRef, useState } from 'react';

import { focusInvalidField } from '../../../components/focus-invalid-field';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { FormModal } from '../components/FormModal';
import { MISSING_VALUE } from '../ec2-format';
import { useDeleteLoadBalancingResource } from '../load-balancers/load-balancers-queries';
import {
  EMPTY_PEM_OBJECT,
  isFileRefused,
  pemObjectErrors,
  PemObjectFields,
  toPemObjectInput,
  validateS3Uri,
} from './PemObjectFields';
import {
  type PemObjectInput,
  type TrustStoreRevocation,
  trustStoresApi,
  type TrustStoreSummary,
} from './trust-stores-api';
import { trustStoreQueryKeys, useTrustStoreMutation } from './trust-stores-queries';

export function TrustStoreStatus({ status }: { status: string | null }) {
  if (!status) return <>{MISSING_VALUE}</>;
  if (status === 'ACTIVE') return <StatusIndicator type="success">Active</StatusIndicator>;
  if (status === 'CREATING') return <StatusIndicator type="in-progress">Creating</StatusIndicator>;
  return <StatusIndicator type="info">{status}</StatusIndicator>;
}

interface PemObjectModalProps<Result> {
  header: string;
  saveLabel: string;
  /** What to do, for the title of an error: "Failed to update the CA bundle". */
  failure: string;
  save: (input: PemObjectInput) => Promise<Result>;
  successMessage: (result: Result) => string;
  onDismiss: () => void;
}

/** The dialog that hands a trust store one more PEM file from S3. */
function PemObjectModal<Result>({
  header,
  saveLabel,
  failure,
  save,
  successMessage,
  onDismiss,
}: PemObjectModalProps<Result>) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const fields = useRef<HTMLDivElement>(null);
  const [file, setFile] = useState(EMPTY_PEM_OBJECT);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const mutation = useTrustStoreMutation(save);

  function submit(): void {
    setHasSubmitted(true);
    if (validateS3Uri(file.s3Uri)) return;
    mutation.mutate(toPemObjectInput(file), {
      onSuccess: (result) => {
        notify({ type: 'success', content: successMessage(result) });
        onDismiss();
      },
      onError: (error) => {
        if (!isFileRefused(error)) reportError(error, failure);
        else if (fields.current) focusInvalidField(fields.current);
      },
    });
  }

  return (
    <FormModal
      header={header}
      saveLabel={saveLabel}
      saving={mutation.isPending}
      fieldsRef={fields}
      onDismiss={onDismiss}
      onSave={submit}
    >
      <PemObjectFields
        value={file}
        onChange={setFile}
        errors={
          hasSubmitted
            ? pemObjectErrors(file, { error: mutation.error, sent: mutation.variables })
            : {}
        }
      />
    </FormModal>
  );
}

export function UpdateCaBundleModal({
  trustStore,
  onDismiss,
}: {
  trustStore: TrustStoreSummary;
  onDismiss: () => void;
}) {
  return (
    <PemObjectModal
      header="Update CA bundle"
      saveLabel="Update"
      failure="Failed to update the CA bundle"
      save={(input) => trustStoresApi.updateCaBundle(trustStore.name, input)}
      successMessage={() => `Successfully updated the CA bundle of ${trustStore.name}.`}
      onDismiss={onDismiss}
    />
  );
}

export function AddRevocationModal({
  trustStore,
  onDismiss,
}: {
  trustStore: TrustStoreSummary;
  onDismiss: () => void;
}) {
  return (
    <PemObjectModal
      header="Add certificate revocation list"
      saveLabel="Add CRL"
      failure="Failed to add the certificate revocation list"
      save={(input) => trustStoresApi.addRevocation(trustStore.name, input)}
      successMessage={({ revocationId }) =>
        `Successfully added certificate revocation list ${revocationId}.`
      }
      onDismiss={onDismiss}
    />
  );
}

export function RemoveRevocationModal({
  trustStore,
  revocation,
  onDismiss,
}: {
  trustStore: TrustStoreSummary;
  revocation: TrustStoreRevocation;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const remove = useTrustStoreMutation(() =>
    trustStoresApi.removeRevocation(trustStore.name, revocation.revocationId),
  );
  return (
    <FormModal
      header="Remove certificate revocation list"
      saveLabel="Remove"
      saving={remove.isPending}
      onDismiss={onDismiss}
      onSave={() =>
        remove.mutate(undefined, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully removed certificate revocation list ${revocation.revocationId}.`,
            });
            onDismiss();
          },
          onError: (error) =>
            reportError(error, 'Failed to remove the certificate revocation list'),
        })
      }
    >
      Remove certificate revocation list <b>{revocation.revocationId}</b> from {trustStore.name}?
      The certificates it revokes are trusted again.
    </FormModal>
  );
}

export function DeleteTrustStoreModal({
  trustStore,
  onDismiss,
  onDeleted,
}: {
  trustStore: TrustStoreSummary;
  onDismiss: () => void;
  onDeleted?: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const remove = useDeleteLoadBalancingResource(
    () => trustStoresApi.deleteTrustStore(trustStore.name),
    trustStoreQueryKeys.detail(trustStore.name),
    ['trust-stores'],
  );
  return (
    <FormModal
      header="Delete trust store"
      saveLabel="Delete"
      saving={remove.isPending}
      onDismiss={onDismiss}
      onSave={() =>
        remove.mutate(undefined, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully deleted trust store ${trustStore.name}`,
            });
            onDismiss();
            onDeleted?.();
          },
          onError: (error) => reportError(error, 'Failed to delete trust store'),
        })
      }
    >
      Are you sure you want to delete the trust store <b>{trustStore.name}</b>? You can&apos;t undo
      this action.
    </FormModal>
  );
}
