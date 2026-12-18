import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { InfoLink } from '../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../config';
import { formatEnabled } from '../../../utils/format';
import { EditSettingButton } from '../components/EditSettingButton';
import { SettingContainer } from '../components/SettingContainer';
import { SSE_C_NAME } from '../encryption/BlockedEncryptionField';
import { formatEncryptionType } from '../s3-format';
import type { BucketEncryption, Section } from '../s3-types';
import { DescribedValue } from './DescribedValue';
import { DEFAULT_ENCRYPTION_DESCRIPTION } from './property-descriptions';

const BUCKET_KEY_DESCRIPTION =
  'When KMS encryption is used to encrypt new objects in this bucket, the bucket key reduces ' +
  'encryption costs by lowering calls to AWS KMS.';
const DEFAULT_KEY_NAME = 'aws/s3';

interface EncryptionSectionProps {
  bucketName: string;
  section: Section<BucketEncryption | null>;
}

export function EncryptionSection({ bucketName, section }: EncryptionSectionProps) {
  return (
    <SettingContainer
      title="Default encryption"
      description={DEFAULT_ENCRYPTION_DESCRIPTION}
      section={section}
      actions={
        <EditSettingButton
          bucketName={bucketName}
          settingId="encryption"
          settingName="Default encryption"
        />
      }
    >
      {(encryption) => {
        const usesKms = encryption !== null && encryption.type !== 'AES256';
        return (
          <KeyValuePairs
            items={[
              {
                label: 'Encryption type',
                info: <InfoLink topic="encryption type" />,
                // A bucket without a configuration still encrypts with SSE-S3.
                value: formatEncryptionType(encryption?.type),
              },
              ...(usesKms
                ? [
                    {
                      label: 'Encryption key',
                      value: encryption.kmsKeyId ?? DEFAULT_KEY_NAME,
                    },
                  ]
                : []),
              {
                label: 'Bucket Key',
                value: (
                  <DescribedValue description={BUCKET_KEY_DESCRIPTION}>
                    {formatEnabled(encryption?.bucketKeyEnabled ?? false)}
                  </DescribedValue>
                ),
              },
              {
                label: 'Blocked encryption types',
                info: <InfoLink topic="blocked encryption types" />,
                value: encryption?.isSseCBlocked ? SSE_C_NAME : EMPTY_VALUE,
              },
            ]}
          />
        );
      }}
    </SettingContainer>
  );
}
