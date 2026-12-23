import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { KmsKeyField } from '../../../components/KmsKeyField';
import type { EncryptionType } from '../ecr-types';
import { AWS_MANAGED_KEY, type EncryptionValues } from './repository-form-model';

interface EncryptionSectionProps {
  values: EncryptionValues;
  keyError: string | null;
  onChange: (changes: Partial<EncryptionValues>) => void;
}

export function EncryptionSection({ values, keyError, onChange }: EncryptionSectionProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Encryption" />}>
          Encryption settings
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Alert type="warning">
          The encryption settings for a repository can&apos;t be changed once the repository is
          created.
        </Alert>
        <FormField
          label="Encryption configuration"
          description="By default, repositories use the industry standard Advanced Encryption Standard (AES) encryption. You can optionally choose to use a key stored in the AWS Key Management Service (KMS) to encrypt the images in your repository."
        >
          <RadioGroup
            value={values.encryptionType}
            onChange={({ detail }) => onChange({ encryptionType: detail.value as EncryptionType })}
            items={[
              {
                value: 'AES256',
                label: 'AES-256',
                description: 'Industry standard Advanced Encryption Standard (AES) encryption',
              },
              {
                value: 'KMS',
                label: 'AWS KMS',
                description: 'AWS Key Management Service (KMS)',
              },
            ]}
          />
        </FormField>
        {values.encryptionType === 'KMS' && (
          <KmsKeyField
            value={values.kmsKey}
            awsManagedKey={AWS_MANAGED_KEY}
            errorText={keyError ?? undefined}
            onChange={(kmsKey) => onChange({ kmsKey })}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}
