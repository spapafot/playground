import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TagsEditor } from '../../../../components/TagsEditor';
import { type TagDraft, toTagMap } from '../../../../utils/tags';
import { KmsKeySelect } from '../../backups/components/KmsKeySelect';
import type { CreateIntegrationInput } from '../connections-types';

// KMS takes 8 pairs, and RDS adds these two of its own
const MAX_CONTEXT_PAIRS = 6;
const RDS_CONTEXT_KEYS: readonly string[] = ['aws:redshift:integration:arn', 'aws:servicename:id'];

export interface EncryptionValues {
  /** Off: RDS encrypts with an AWS owned key. */
  isCustomized: boolean;
  keyArn: string | null;
  context: TagDraft[];
}

export const DEFAULT_ENCRYPTION: EncryptionValues = {
  isCustomized: false,
  keyArn: null,
  context: [],
};

function contextKeyErrors(context: readonly TagDraft[]): (string | null)[] {
  const keys = context.map((pair) => pair.key.trim());
  return keys.map((key, index) => {
    if (!key) return 'Enter a key.';
    if (RDS_CONTEXT_KEYS.includes(key)) return 'RDS adds this pair itself.';
    return keys.indexOf(key) < index ? 'Keys must be unique.' : null;
  });
}

export interface EncryptionErrors {
  key: string | null;
  context: (string | null)[];
}

export function encryptionErrors(values: EncryptionValues): EncryptionErrors {
  if (!values.isCustomized) return { key: null, context: [] };
  return {
    key: values.keyArn ? null : 'Choose an AWS KMS key.',
    context: contextKeyErrors(values.context),
  };
}

export function hasEncryptionErrors({ key, context }: EncryptionErrors): boolean {
  return key !== null || context.some((error) => error !== null);
}

/** What the create request says about the encryption: nothing for the AWS owned key. */
export function encryptionInput({
  isCustomized,
  keyArn,
  context,
}: EncryptionValues): Pick<CreateIntegrationInput, 'kmsKeyId' | 'encryptionContext'> {
  if (!isCustomized || !keyArn) return {};
  return {
    kmsKeyId: keyArn,
    encryptionContext: context.length > 0 ? toTagMap(context) : undefined,
  };
}

interface EncryptionSectionProps {
  values: EncryptionValues;
  onChange: (changes: Partial<EncryptionValues>) => void;
  errors: EncryptionErrors | null;
}

/** "Encryption": the AWS owned key, or a customer managed key with an encryption context. */
export function EncryptionSection({ values, onChange, errors }: EncryptionSectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="By default, RDS encrypts all integrations with an AWS owned key. You can't change the encryption settings after you create the integration."
        >
          Encryption
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Checkbox
          checked={values.isCustomized}
          onChange={({ detail }) => onChange({ isCustomized: detail.checked })}
          description="Choose a customer managed key instead of the AWS owned key."
        >
          Customize encryption settings
        </Checkbox>
        {values.isCustomized && (
          <FormField
            label="AWS KMS key"
            description="In AWS, the key policy has to allow redshift.amazonaws.com the action kms:CreateGrant. The emulator doesn't check this."
            errorText={errors?.key}
          >
            <KmsKeySelect
              keys="customer"
              value={values.keyArn}
              onChange={(keyArn) => onChange({ keyArn })}
              invalid={Boolean(errors?.key)}
              allowCreate
            />
          </FormField>
        )}
        {values.isCustomized && (
          <FormField
            label={
              <>
                Encryption context - <i>optional</i>
              </>
            }
            description="Key-value pairs that KMS checks and logs together with the key. They are not secret."
          >
            <TagsEditor
              tags={values.context}
              onChange={(context) => onChange({ context })}
              keyErrors={errors?.context}
              maxTags={MAX_CONTEXT_PAIRS}
              empty="No encryption context added."
              addButtonText="Add encryption context"
              additionalInfo={(remaining) =>
                remaining > 0
                  ? `You can add up to ${remaining} more.`
                  : `You have added all ${MAX_CONTEXT_PAIRS} pairs that an integration can have.`
              }
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}
