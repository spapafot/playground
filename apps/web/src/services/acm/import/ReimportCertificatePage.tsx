import Alert from '@cloudscape-design/components/alert';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { acmPaths } from '../acm-paths';
import { useCertificate } from '../acm-queries';
import type { CertificateDetail } from '../acm-types';
import { CertificateNotFound } from '../CertificateNotFound';
import { CertificateMaterialFields } from './CertificateMaterialFields';
import { useImportForm } from './use-import-form';

const TITLE = 'Reimport certificate';

function ReimportForm({ certificate }: { certificate: CertificateDetail }) {
  const navigate = useNavigate();
  const form = useImportForm({
    certificateId: certificate.id,
    successMessage: (certificateId) =>
      `Successfully reimported certificate with ID ${certificateId}.`,
    failureHeader: 'Failed to reimport the certificate',
  });

  return (
    <form ref={form.formRef} noValidate onSubmit={(event) => form.submit(event, { isValid: true })}>
      <Form
        header={<Header variant="h1">{TITLE}</Header>}
        actions={
          <FormActions
            submitLabel="Reimport certificate"
            isSubmitting={form.isPending}
            onCancel={() => navigate(acmPaths.certificate(certificate.id))}
          />
        }
      >
        <SpaceBetween size="l">
          <Alert type="info">
            The new certificate replaces the one for {certificate.domainName || certificate.id} and
            keeps its ARN and its tags.
          </Alert>
          <CertificateMaterialFields
            draft={form.draft}
            errors={form.errors}
            onChange={form.change}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture: the import page for a certificate that is there already. */
export function ReimportCertificatePage() {
  const { certificateId = '' } = useParams();
  const { data: certificate, error, refetch } = useCertificate(certificateId);

  function renderContent() {
    if (certificate) {
      return (
        <Alert type="error" header="This certificate can't be reimported">
          Only an imported certificate can be replaced.{' '}
          <RouterLink href={acmPaths.certificate(certificateId)}>
            Back to the certificate
          </RouterLink>
        </Alert>
      );
    }
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="certificate"
          onRetry={() => void refetch()}
        />
      );
    }
    return <LoadingState text="Loading certificate" />;
  }

  if (isNotFound(error)) return <CertificateNotFound certificateId={certificateId} />;
  if (certificate?.type === 'IMPORTED') return <ReimportForm certificate={certificate} />;
  return (
    <SpaceBetween size="l">
      <Header variant="h1">{TITLE}</Header>
      {renderContent()}
    </SpaceBetween>
  );
}
