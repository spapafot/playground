import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../components/RouterLink';
import { acmPaths } from '../acm-paths';
import { useCertificate } from '../acm-queries';
import type { CertificateDetail } from '../acm-types';
import { CertificateNotFound } from '../CertificateNotFound';
import { type CertificateToDelete, DeleteCertificatesModal } from '../DeleteCertificatesModal';
import { AssociatedResources } from './AssociatedResources';
import { CertificateDetails } from './CertificateDetails';
import { CertificateStatusContainer } from './CertificateStatusContainer';
import { CertificateTags } from './CertificateTags';
import { CertificateValidity } from './CertificateValidity';
import { DomainValidationTable } from './DomainValidationTable';
import { ValidationAlert } from './ValidationAlert';

function CertificateActions({
  certificate,
  onDelete,
}: {
  certificate: CertificateDetail;
  onDelete: () => void;
}) {
  const followLink = useFollowLink();
  return (
    <SpaceBetween direction="horizontal" size="xs">
      {certificate.type === 'IMPORTED' && (
        <Button href={acmPaths.reimportCertificate(certificate.id)} onFollow={followLink}>
          Reimport certificate
        </Button>
      )}
      <Button onClick={onDelete}>Delete</Button>
    </SpaceBetween>
  );
}

export function CertificatePage() {
  const { certificateId = '' } = useParams();
  const navigate = useNavigate();
  const { data: certificate, error, refetch } = useCertificate(certificateId);
  const [toDelete, setToDelete] = useState<CertificateToDelete | null>(null);

  const isGone = isNotFound(error);

  // The page can learn of its own deletion before the open dialog does, which then reports it
  if (isGone && !toDelete) return <CertificateNotFound certificateId={certificateId} />;

  function renderContent() {
    if (!certificate) {
      return error ? (
        <ResourceErrorAlert
          error={error}
          resourceLabel="certificate"
          onRetry={() => void refetch()}
        />
      ) : (
        <LoadingState text="Loading certificate" />
      );
    }
    return (
      <SpaceBetween size="l">
        {error && !isGone && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="certificate"
            onRetry={() => void refetch()}
          />
        )}
        <ValidationAlert certificate={certificate} />
        <CertificateStatusContainer certificate={certificate} />
        <CertificateDetails certificate={certificate} />
        <CertificateValidity certificate={certificate} />
        {certificate.domainValidations.length > 0 && (
          <DomainValidationTable certificate={certificate} />
        )}
        <AssociatedResources arns={certificate.inUseBy} />
        <CertificateTags certificate={certificate} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            certificate && (
              <CertificateActions
                certificate={certificate}
                onDelete={() =>
                  setToDelete({
                    id: certificate.id,
                    domainName: certificate.domainName,
                    isInUse: certificate.inUseBy.length > 0,
                  })
                }
              />
            )
          }
        >
          {certificateId}
        </Header>
      }
    >
      {renderContent()}
      {toDelete && (
        <DeleteCertificatesModal
          certificates={[toDelete]}
          title="Delete certificate?"
          onDismiss={() => setToDelete(null)}
          onDeleted={() => navigate(acmPaths.certificates)}
        />
      )}
    </ContentLayout>
  );
}
