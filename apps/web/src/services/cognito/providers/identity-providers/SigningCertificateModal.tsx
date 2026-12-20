import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonBlock } from '../../../../components/JsonBlock';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { downloadTextFile } from '../../../../utils/download-text-file';
import { useSigningCertificate } from '../providers-queries';

const CERTIFICATE_MIME_TYPE = 'application/x-x509-ca-cert';

/** "View signing certificate" (built without a capture): the pool's SAML signing certificate. */
export function SigningCertificateModal({
  poolId,
  onDismiss,
}: {
  poolId: string;
  onDismiss: () => void;
}) {
  const certificate = useSigningCertificate(poolId, true);

  return (
    <Modal
      visible
      size="large"
      header="Signing certificate"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Close
            </Button>
            <Button
              variant="primary"
              iconName="download"
              disabled={!certificate.data}
              onClick={() => {
                if (certificate.data) {
                  downloadTextFile(`${poolId}.crt`, certificate.data, CERTIFICATE_MIME_TYPE);
                }
              }}
            >
              Download
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          SAML identity providers use this certificate to check the authentication and sign-out
          requests that your user pool signs.
        </Box>
        {certificate.isPending && <LoadingState text="Loading signing certificate" />}
        {certificate.error && (
          <ResourceErrorAlert
            error={certificate.error}
            resourceLabel="signing certificate"
            onRetry={() => void certificate.refetch()}
          />
        )}
        {certificate.data && (
          <JsonBlock text={certificate.data} label="Signing certificate" showCopyButton />
        )}
      </SpaceBetween>
    </Modal>
  );
}
