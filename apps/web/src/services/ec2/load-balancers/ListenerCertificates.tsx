import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useRef, useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { dialogFailure } from '../../../components/dialog-failure';
import { EmptyState } from '../../../components/EmptyState';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import {
  emptyCertificateDraft,
  toCertificateInput,
  isCertificateRefused,
  refusedCertificateErrors,
  validateCertificate,
} from './certificate-draft';
import { CertificateFields } from './CertificateFields';
import { hasMessages } from './listener-draft';
import { listenerLabel } from './load-balancer-format';
import type { CertificateInput, ListenerCertificate, ListenerSummary } from './load-balancer-types';
import { loadBalancersApi } from './load-balancers-api';
import { useListenerCertificates, useLoadBalancingMutation } from './load-balancers-queries';

interface ListenerCertificatesProps {
  loadBalancerName: string;
  listener: ListenerSummary;
}

function AddCertificateModal({
  loadBalancerName,
  listener,
  certificates,
  onDismiss,
}: ListenerCertificatesProps & {
  certificates: readonly ListenerCertificate[];
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const fields = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(() => emptyCertificateDraft());
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const add = useLoadBalancingMutation<CertificateInput>((input) =>
    loadBalancersApi.addCertificate(loadBalancerName, listener.listenerId, input),
  );
  const isListed =
    draft.source === 'acm' &&
    certificates.some((certificate) => certificate.certificateArn === draft.certificateArn);
  const errors = isListed
    ? { certificateArn: 'The listener already has this certificate.' }
    : validateCertificate(draft);

  function submit(): void {
    setHasSubmitted(true);
    if (hasMessages(errors)) return;
    add.mutate(toCertificateInput(draft), {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully added the certificate.' });
        onDismiss();
      },
      onError: (error) => {
        if (isCertificateRefused(error) && fields.current) focusInvalidField(fields.current);
      },
    });
  }

  return (
    <FormModal
      header="Add certificate"
      saveLabel="Add certificate"
      saving={add.isPending}
      fieldsRef={fields}
      error={
        isCertificateRefused(add.error)
          ? undefined
          : dialogFailure(add.error, 'Failed to add the certificate')
      }
      onSave={submit}
      onDismiss={onDismiss}
    >
      <CertificateFields
        idPrefix="listener-certificate"
        description="The listener uses it for clients that ask for one of its domain names."
        draft={draft}
        errors={
          hasSubmitted
            ? { ...errors, ...refusedCertificateErrors(add.error, add.variables, draft) }
            : {}
        }
        onChange={setDraft}
      />
    </FormModal>
  );
}

function RemoveCertificatesModal({
  loadBalancerName,
  listener,
  certificates,
  onDismiss,
  onRemoved,
}: ListenerCertificatesProps & {
  certificates: readonly ListenerCertificate[];
  onDismiss: () => void;
  onRemoved: () => void;
}) {
  const { notify } = useNotifications();
  const remove = useLoadBalancingMutation((arns: string[]) =>
    loadBalancersApi.removeCertificates(loadBalancerName, listener.listenerId, arns),
  );
  return (
    <FormModal
      header="Remove certificates"
      saveLabel="Remove"
      saving={remove.isPending}
      error={dialogFailure(remove.error, 'Failed to remove the certificates')}
      onDismiss={onDismiss}
      onSave={() =>
        remove.mutate(
          certificates.map((certificate) => certificate.certificateArn),
          {
            onSuccess: () => {
              notify({ type: 'success', content: 'Successfully removed the certificates.' });
              onDismiss();
              onRemoved();
            },
          },
        )
      }
    >
      Remove{' '}
      {certificates.length === 1 ? 'this certificate' : `${certificates.length} certificates`} from
      the listener? The certificates stay in ACM.
    </FormModal>
  );
}

/** The certificates of a secure listener: the default one, and the ones for other host names. */
export function ListenerCertificates({ loadBalancerName, listener }: ListenerCertificatesProps) {
  const certificates = useListenerCertificates(loadBalancerName, listener.listenerId);
  const [selected, setSelected] = useState<ListenerCertificate[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [removing, setRemoving] = useState<ListenerCertificate[] | undefined>();

  return (
    <>
      <Table
        items={certificates.data ?? []}
        trackBy="certificateArn"
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        isItemDisabled={(certificate) => certificate.isDefault}
        loading={certificates.isPending}
        loadingText="Loading certificates"
        ariaLabels={{
          selectionGroupLabel: 'Certificates selection',
          allItemsSelectionLabel: () => 'Select all certificates',
          itemSelectionLabel: (_selection, certificate) =>
            `Select certificate ${certificate.certificateArn}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${certificates.data?.length ?? 0})`}
            description={`Certificates of the ${listenerLabel(listener)} listener. Edit the listener to change the default one.`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={selected.length === 0} onClick={() => setRemoving(selected)}>
                  Remove
                </Button>
                <Button disabled={!certificates.data} onClick={() => setIsAdding(true)}>
                  Add certificate
                </Button>
              </SpaceBetween>
            }
          >
            Listener certificates
          </Header>
        }
        empty={
          <EmptyState
            title="No certificates"
            description={certificates.error?.message ?? 'This listener has no certificates.'}
          />
        }
        columnDefinitions={[
          {
            id: 'arn',
            header: 'Certificate ARN',
            cell: (certificate) => (
              <CopyableValue label="Certificate ARN" value={certificate.certificateArn} />
            ),
            isRowHeader: true,
          },
          {
            id: 'default',
            header: 'Default',
            cell: (certificate) => (certificate.isDefault ? 'Yes' : 'No'),
          },
        ]}
      />
      {isAdding && (
        <AddCertificateModal
          loadBalancerName={loadBalancerName}
          listener={listener}
          certificates={certificates.data ?? []}
          onDismiss={() => setIsAdding(false)}
        />
      )}
      {removing && (
        <RemoveCertificatesModal
          loadBalancerName={loadBalancerName}
          listener={listener}
          certificates={removing}
          onDismiss={() => setRemoving(undefined)}
          onRemoved={() => setSelected([])}
        />
      )}
    </>
  );
}
