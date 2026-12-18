import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { downloadTextFile } from '../../../utils/download-text-file';
import { usePublicKey } from '../kms-queries';

const PEM_MIME_TYPE = 'application/x-pem-file';

/** Built without a capture: the public key of an asymmetric key, as PEM. */
export function PublicKeyTab({ keyId }: { keyId: string }) {
  const { data: publicKey, error, isPending, refetch } = usePublicKey(keyId);

  function renderContent() {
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
