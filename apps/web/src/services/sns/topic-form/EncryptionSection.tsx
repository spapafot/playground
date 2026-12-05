import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import { OptionalHeading } from './OptionalHeading';
import { DEFAULT_KMS_KEY_ID } from './topic-form-model';
import type { TopicFormSectionProps } from './topic-form-types';

const ENCRYPTION_DOCUMENTATION_URL =
  'https://docs.aws.amazon.com/sns/latest/dg/sns-server-side-encryption.html';

export function EncryptionSection({ mode, values, errors, onChange }: TopicFormSectionProps) {
  return (
    <ExpandableSection
      variant="container"
      headingTagOverride="h2"
      defaultExpanded={mode === 'edit'}
      headerText={<OptionalHeading text="Encryption" />}
      headerDescription={
        'Amazon SNS provides in-transit encryption by default. Enabling server-side encryption ' +
        'adds at-rest encryption to your topic.'
      }
    >
      <SpaceBetween size="l">
        <Toggle
          ariaLabel="Enable encryption"
          checked={values.encryptionEnabled}
          description={
            'Enabling server side encryption adds at-rest encryption to your topic. Amazon SNS ' +
            'encrypts your message as soon as it is received. The message is decrypted ' +
            'immediately prior to delivery.'
          }
          onChange={({ detail }) => onChange({ encryptionEnabled: detail.checked })}
        >
          Encryption{' '}
          <Link href={ENCRYPTION_DOCUMENTATION_URL} external variant="primary" fontSize="inherit">
            Learn more
          </Link>
        </Toggle>
        {values.encryptionEnabled && (
          <FormField
            label="AWS KMS key"
            description="Enter a KMS key alias, key ID or key ARN."
            errorText={errors.fields.kmsKeyId}
          >
            <Input
              value={values.kmsKeyId}
              placeholder={DEFAULT_KMS_KEY_ID}
              onChange={({ detail }) => onChange({ kmsKeyId: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </ExpandableSection>
  );
}
