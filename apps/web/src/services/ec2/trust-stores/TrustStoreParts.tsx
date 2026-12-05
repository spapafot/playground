import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { MISSING_VALUE } from '../ec2-format';
import { useDeleteLoadBalancingResource } from '../load-balancers/load-balancers-queries';
import { FormModal } from '../load-balancers/LoadBalancerModals';
import { trustStoresApi, type TrustStoreSummary } from './trust-stores-api';
import { trustStoreQueryKeys, useTrustStoreMutation } from './trust-stores-queries';

const S3_URI_PATTERN = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]\/.+$/;

export function validateS3Uri(uri: string): string | undefined {
  return S3_URI_PATTERN.test(uri.trim())
    ? undefined
    : 'Enter an S3 URI such as s3://bucket/prefix/object.';
}

export function TrustStoreStatus({ status }: { status: string | null }) {
  if (!status) return <>{MISSING_VALUE}</>;
  if (status === 'ACTIVE') return <StatusIndicator type="success">Active</StatusIndicator>;
  if (status === 'CREATING') return <StatusIndicator type="in-progress">Creating</StatusIndicator>;
  return <StatusIndicator type="info">{status}</StatusIndicator>;
}

interface CaBundleFieldsProps {
  s3Uri: string;
  objectVersion: string;
  onS3UriChange: (value: string) => void;
  onObjectVersionChange: (value: string) => void;
  s3UriError?: string;
}

/** "S3 URI" and "Object version - optional" of the CA bundle. */
export function CaBundleFields({
  s3Uri,
  objectVersion,
  onS3UriChange,
  onObjectVersionChange,
  s3UriError,
}: CaBundleFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="S3 URI"
        controlId="ca-bundle-s3-uri"
        constraintText="Format: s3://bucket/prefix/object"
        errorText={s3UriError}
      >
        <Input
          controlId="ca-bundle-s3-uri"
          type="search"
          placeholder="s3://bucket/prefix/object"
          value={s3Uri}
          onChange={({ detail }) => onS3UriChange(detail.value)}
        />
      </FormField>
      <FormField
        label={
          <>
            Object version - <i>optional</i>
          </>
        }
        controlId="ca-bundle-object-version"
        description="Leave empty to use the latest version of the object."
      >
        <Input
          controlId="ca-bundle-object-version"
          value={objectVersion}
          onChange={({ detail }) => onObjectVersionChange(detail.value)}
        />
      </FormField>
    </SpaceBetween>
  );
}

export function UpdateCaBundleModal({
  trustStore,
  onDismiss,
}: {
  trustStore: TrustStoreSummary;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [s3Uri, setS3Uri] = useState('');
  const [objectVersion, setObjectVersion] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const update = useTrustStoreMutation(() =>
    trustStoresApi.updateCaBundle(trustStore.name, {
      s3Uri: s3Uri.trim(),
      objectVersion: objectVersion.trim() || undefined,
    }),
  );
  const s3UriError = validateS3Uri(s3Uri);
  return (
    <FormModal
      header="Update CA bundle"
      saveLabel="Update"
      saving={update.isPending}
      onDismiss={onDismiss}
      onSave={() => {
        setHasSubmitted(true);
        if (s3UriError) return;
        update.mutate(undefined, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully updated the CA bundle of ${trustStore.name}.`,
            });
            onDismiss();
          },
          onError: (error) => reportError(error, 'Failed to update the CA bundle'),
        });
      }}
    >
      <CaBundleFields
        s3Uri={s3Uri}
        objectVersion={objectVersion}
        onS3UriChange={setS3Uri}
        onObjectVersionChange={setObjectVersion}
        s3UriError={hasSubmitted ? s3UriError : undefined}
      />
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
