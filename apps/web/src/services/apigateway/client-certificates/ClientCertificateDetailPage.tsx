import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { ResourceTags } from '../ApiTags';
import { apigatewayPaths } from '../apigateway-paths';
import { CertificateDescriptionModal } from './CertificateDescriptionModal';
import { DELETE_CERTIFICATE_WARNING } from './ClientCertificatesPage';
import {
  useClientCertificate,
  useDeleteClientCertificate,
  useSetClientCertificateTags,
  useUpdateClientCertificate,
} from './client-certificates-queries';

const DETAIL_COLUMNS = 2;

type OpenModal = 'edit' | 'delete' | null;

/** Built without a capture: one certificate with its PEM-encoded public certificate. */
export function ClientCertificateDetailPage() {
  const certificateId = useParams().certificateId ?? '';
  const navigate = useNavigate();
  const { data: certificate, error, isPending, refetch } = useClientCertificate(certificateId);
  const update = useUpdateClientCertificate(certificateId);
  const deleteCertificate = useDeleteClientCertificate();
  const setTags = useSetClientCertificateTags(certificateId);
  const [modal, setModal] = useState<OpenModal>(null);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Client certificate not found"
        message={`The client certificate ${certificateId} does not exist or was deleted.`}
        backHref={apigatewayPaths.clientCertificates}
        backText="Back to client certificates"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="client certificate"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading client certificate" />;

  const pem = certificate.pemEncodedCertificate;
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => setModal('delete')}>Delete</Button>
              <Button onClick={() => setModal('edit')}>Edit</Button>
            </SpaceBetween>
          }
        >
          {certificate.id}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Certificate details</Header>}>
          <KeyValuePairs
            columns={DETAIL_COLUMNS}
            items={[
              { label: 'Certificate ID', value: certificate.id },
              { label: 'Description', value: certificate.description ?? EMPTY_VALUE },
              { label: 'Created', value: formatDateTime(certificate.createdDate) },
              { label: 'Expires', value: formatDateTime(certificate.expirationDate) },
            ]}
          />
        </Container>
        <Container
          header={
            <Header
              variant="h2"
              description="Backends trust this public certificate to check the calls of the stages that use it."
              actions={
                pem && (
                  <CopyToClipboard
                    variant="button"
                    textToCopy={pem}
                    copyButtonText="Copy"
                    copySuccessText="PEM-encoded certificate copied"
                    copyErrorText="The certificate could not be copied"
                  />
                )
              }
            >
              PEM-encoded certificate
            </Header>
          }
        >
          {pem ? (
            <Box variant="code">
              <pre aria-label="PEM-encoded certificate">{pem.replace(/\r/g, '')}</pre>
            </Box>
          ) : (
            EMPTY_VALUE
          )}
        </Container>
        <ResourceTags
          tags={certificate.tags}
          resourceName={certificate.id}
          setTags={setTags}
          emptyDescription="This certificate has no tags."
        />
      </SpaceBetween>
      {modal === 'edit' && (
        <CertificateDescriptionModal
          header="Edit certificate"
          submitLabel="Save changes"
          initialDescription={certificate.description ?? ''}
          mutation={update}
          successMessage={() => `Successfully updated client certificate ${certificate.id}.`}
          failureMessage={`Failed to update client certificate ${certificate.id}`}
          onDone={() => setModal(null)}
          onDismiss={() => setModal(null)}
        />
      )}
      {modal === 'delete' && (
        <DeleteResourceModal
          resourceType="client certificate"
          name={certificate.id}
          deletion={deleteCertificate}
          variables={certificate.id}
          onDismiss={() => setModal(null)}
          onDeleted={() => navigate(apigatewayPaths.clientCertificates)}
        >
          {DELETE_CERTIFICATE_WARNING}
        </DeleteResourceModal>
      )}
    </ContentLayout>
  );
}
