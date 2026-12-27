import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { SnapshotEncryption } from '../use-snapshot-encryption';
import { KmsKeySelect } from './KmsKeySelect';

const SOURCE_KEY_REPLACED =
  "The key of the source snapshot can't be used, for example because it is disabled. aws/rds is selected instead.";

interface SnapshotEncryptionContainerProps {
  encryption: SnapshotEncryption;
  description: string;
  showsErrors: boolean;
}

/** "Encryption" of Copy snapshot and Migrate snapshot. */
export function SnapshotEncryptionContainer({
  encryption,
  description,
  showsErrors,
}: SnapshotEncryptionContainerProps) {
  const isInvalid = showsErrors && encryption.isKeyMissing;
  return (
    <Container header={<Header variant="h2">Encryption</Header>}>
      <SpaceBetween size="l">
        <Checkbox
          checked={encryption.isEncrypted}
          disabled={encryption.isFixed}
          onChange={({ detail }) => encryption.setIsEncrypted(detail.checked)}
          description={description}
        >
          Enable encryption
        </Checkbox>
        {encryption.isEncrypted && (
          <FormField
            label="AWS KMS key"
            warningText={encryption.isSourceKeyReplaced ? SOURCE_KEY_REPLACED : null}
            errorText={isInvalid ? 'Choose an AWS KMS key.' : null}
          >
            <KmsKeySelect
              keys="all"
              value={encryption.keyArn}
              onChange={encryption.setKeyArn}
              invalid={isInvalid}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}
