import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { downloadTextFile } from '../../../utils/download-text-file';
import { usePublicKey } from '../kms-queries';

const PEM_MIME_TYPE = 'application/x-pem-file';

interface PublicKeyTabProps {
  keyId: string;
  /** KMS refuses GetPublicKey for a key pending deletion, so the tab says why instead. */
  pendingDeletion: boolean;
}

/** Built without a capture: the public key of an asymmetric key, as PEM. */
export function PublicKeyTab({ keyId, pendingDeletion }: PublicKeyTabProps) {
  const { data: publicKey, error, isPending, refetch } = usePublicKey(keyId, !pendingDeletion);

  function renderContent() {
    if (pendingDeletion) {
      return (
        <Alert type="info" header="Public key not available">
          AWS KMS doesn&apos;t return the public key of a key that is pending deletion. Cancel key
          deletion to see and download it.
        </Alert>
      );
    }
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="public key"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending) return <LoadingState text="Loading public key" />;
    return <JsonBlock text={publicKey.pem} label="Public key" showCopyButton />;
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Share the public key with anyone who verifies signatures, encrypts data or derives shared secrets with this key outside of AWS KMS."
          actions={
            <Button
              iconName="download"
              disabled={!publicKey}
              onClick={() =>
                publicKey && downloadTextFile(`${keyId}.pem`, publicKey.pem, PEM_MIME_TYPE)
              }
            >
              Download
            </Button>
          }
        >
          Public key
        </Header>
      }
    >
      {renderContent()}
    </Container>
  );
}
