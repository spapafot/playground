import Button from '@cloudscape-design/components/button';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { apigatewayPaths } from '../apigateway-paths';
import { CertificateDescriptionModal } from './CertificateDescriptionModal';
import {
  useClientCertificates,
  useDeleteClientCertificate,
  useGenerateClientCertificate,
} from './client-certificates-queries';
import type { ClientCertificate } from './client-certificates-types';

/** The dialog keeps its certificate, so it outlives the row the refreshed list drops. */
type OpenModal = { kind: 'generate' } | { kind: 'delete'; id: string } | null;

export const DELETE_CERTIFICATE_WARNING =
  'API Gateway refuses to delete a certificate that a stage still uses.';

/** Built without a capture: the certificates REST stages present to their HTTP backends. */
export function ClientCertificatesPage() {
  const navigate = useNavigate();
  const certificates = useClientCertificates();
  const generate = useGenerateClientCertificate();
  const deleteCertificate = useDeleteClientCertificate();
  const [modal, setModal] = useState<OpenModal>(null);

  return (
    <>
      <ResourceTable<ClientCertificate>
        title="Client certificates"
        variant="full-page"
        description="A REST API stage presents its client certificate to HTTP backends, which can check with the certificate's public key that calls come from API Gateway."
        query={certificates}
        isSelectable
        getKey={(certificate) => certificate.id}
        getName={(certificate) => certificate.id}
        getSearchTexts={(certificate) => [certificate.id, certificate.description ?? '']}
        columnDefinitions={[
          {
            id: 'id',
            header: 'Certificate ID',
            cell: (certificate) => (
              <Link
                href={apigatewayPaths.clientCertificate(certificate.id)}
                onFollow={(event) => {
                  event.preventDefault();
                  navigate(apigatewayPaths.clientCertificate(certificate.id));
                }}
              >
                {certificate.id}
              </Link>
            ),
            isRowHeader: true,
          },
          {
            id: 'description',
            header: 'Description',
            cell: (certificate) => certificate.description ?? EMPTY_VALUE,
          },
          {
            id: 'created',
            header: 'Created',
            cell: (certificate) => formatDateTime(certificate.createdDate),
          },
          {
            id: 'expires',
            header: 'Expires',
            cell: (certificate) => formatDateTime(certificate.expirationDate),
          },
        ]}
        emptyTitle="No client certificates"
        emptyDescription="Generate a certificate, then choose it on a REST API stage."
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              ariaLabel="Delete client certificate"
              disabled={!selected}
              onClick={() => selected && setModal({ kind: 'delete', id: selected.id })}
            >
              Delete
            </Button>
            <Button variant="primary" onClick={() => setModal({ kind: 'generate' })}>
              Generate certificate
            </Button>
          </SpaceBetween>
        )}
      />
      {modal?.kind === 'generate' && (
        <CertificateDescriptionModal
          header="Generate certificate"
          submitLabel="Generate certificate"
          initialDescription=""
          mutation={generate}
          successMessage={(certificate) =>
            `Successfully generated client certificate ${certificate.id}.`
          }
          failureMessage="Failed to generate the certificate"
          onDone={(certificate) => navigate(apigatewayPaths.clientCertificate(certificate.id))}
          onDismiss={() => setModal(null)}
        />
      )}
      {modal?.kind === 'delete' && (
        <DeleteResourceModal
          resourceType="client certificate"
          name={modal.id}
          deletion={deleteCertificate}
          variables={modal.id}
          onDismiss={() => setModal(null)}
        >
          {DELETE_CERTIFICATE_WARNING}
        </DeleteResourceModal>
      )}
    </>
  );
}
