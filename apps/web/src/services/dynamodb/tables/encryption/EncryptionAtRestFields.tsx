import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles, { type TilesProps } from '@cloudscape-design/components/tiles';

import { KmsKeyField } from '../../../../components/KmsKeyField';
import type { EncryptionType } from '../../dynamodb-types';
import { DYNAMODB_AWS_MANAGED_KEY, type EncryptionDraft } from './encryption-form';

const ENCRYPTION_TILES: TilesProps.TilesDefinition[] = [
  {
    value: 'AWS_OWNED',
    label: 'Owned by Amazon DynamoDB',
    description: 'AWS owns and manages the key. You are not charged for it.',
  },
  {
    value: 'AWS_MANAGED',
    label: 'AWS managed key',
    description: `Key alias: ${DYNAMODB_AWS_MANAGED_KEY}. AWS KMS charges apply.`,
  },
  {
    value: 'CUSTOMER_MANAGED',
    label: 'Stored in your account, and owned and managed by you',
    description: 'Customer managed key. AWS KMS charges apply.',
  },
];

interface EncryptionAtRestFieldsProps {
  draft: EncryptionDraft;
  errorText?: string;
  onChange: (draft: EncryptionDraft) => void;
}

/** The "Encryption at rest" key management tiles and, for a customer managed key, the key. */
export function EncryptionAtRestFields({
  draft,
  errorText,
  onChange,
}: EncryptionAtRestFieldsProps) {
  return (
    <SpaceBetween size="l">
      <Tiles
        ariaLabel="Encryption key management"
        columns={3}
        value={draft.type}
        items={ENCRYPTION_TILES}
        onChange={({ detail }) => onChange({ ...draft, type: detail.value as EncryptionType })}
      />
      {draft.type === 'CUSTOMER_MANAGED' && (
        <KmsKeyField
          value={draft.kmsKeyId}
          errorText={errorText}
          onChange={(kmsKeyId) => onChange({ ...draft, kmsKeyId })}
        />
      )}
    </SpaceBetween>
  );
}
