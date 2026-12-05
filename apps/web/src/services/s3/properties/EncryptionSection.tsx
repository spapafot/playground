import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { formatEnabled } from '../../../utils/format';
import { InfoLink } from '../../../components/InfoLink';
import { SettingsSection } from '../components/SettingsSection';
import { formatEncryptionType } from '../s3-format';
import type { BucketEncryption, Section } from '../s3-types';
import { DescribedValue } from './DescribedValue';
import { DEFAULT_ENCRYPTION_DESCRIPTION } from './property-descriptions';

const BUCKET_KEY_DESCRIPTION =
  'When KMS encryption is used to encrypt new objects in this bucket, the bucket key reduces ' +
  'encryption costs by lowering calls to AWS KMS.';

export function EncryptionSection({ section }: { section: Section<BucketEncryption | null> }) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={DEFAULT_ENCRYPTION_DESCRIPTION}
          actions={
            <Button disabled ariaLabel="Edit Default encryption">
              Edit
            </Button>
          }
        >
          Default encryption
        </Header>
      }
    >
      <SettingsSection section={section}>
        {(encryption) => (
          <KeyValuePairs
            items={[
              {
                label: 'Encryption type',
                info: <InfoLink topic="encryption type" />,
                // A bucket without a configuration still encrypts with SSE-S3.
                value: formatEncryptionType(encryption?.type),
              },
              {
                label: 'Bucket Key',
                value: (
                  <DescribedValue description={BUCKET_KEY_DESCRIPTION}>
                    {formatEnabled(encryption?.bucketKeyEnabled ?? false)}
                  </DescribedValue>
                ),
              },
            ]}
          />
        )}
      </SettingsSection>
    </Container>
  );
}
