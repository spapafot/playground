import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { KmsKeyField } from '../../../../components/KmsKeyField';
import { TagsEditor } from '../../../../components/TagsEditor';
import { MAX_TAG_COUNT, type TagDraft } from '../../../../utils/tags';
import type { KmsKeyDraft } from '../../components/kms-key-draft';

type KeyChoice = 'default' | 'custom';

const KEY_CHOICES: { value: KeyChoice; label: string; description: string }[] = [
  {
    value: 'default',
    label: 'Use default KMS Key',
    description:
      'Bedrock encrypts your transient data with a key that AWS owns and manages for you, by default.',
  },
  {
    value: 'custom',
    label: 'Choose a different AWS KMS key',
    description: 'Choose a key you have permission to use, or create a new one.',
  },
];

function tagsInfo(remaining: number): string {
  return remaining === MAX_TAG_COUNT
    ? `You can add up to ${MAX_TAG_COUNT} tags.`
    : `You can add up to ${remaining} more tags.`;
}

interface PolicyAdvancedSettingsProps {
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  tags: TagDraft[];
  tagErrors: Array<string | null>;
  onTagsChange: (tags: TagDraft[]) => void;
  kmsKey: KmsKeyDraft;
  kmsKeyError?: string;
  onKmsKeyChange: (kmsKey: KmsKeyDraft) => void;
}

/** "Advanced settings" of Create policy: tags and the KMS key. */
export function PolicyAdvancedSettings({
  expanded,
  onExpandedChange,
  tags,
  tagErrors,
  onTagsChange,
  kmsKey,
  kmsKeyError,
  onKmsKeyChange,
}: PolicyAdvancedSettingsProps) {
  return (
    <ExpandableSection
      variant="container"
      headerText="Advanced settings"
      expanded={expanded}
      onChange={({ detail }) => onExpandedChange(detail.expanded)}
    >
      <SpaceBetween size="l">
        <FormField
          stretch
          label="Tags"
          description="A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs."
        >
          <TagsEditor
            tags={tags}
            keyErrors={Object.fromEntries(tagErrors.map((error, index) => [index, error]))}
            additionalInfo={tagsInfo}
            onChange={onTagsChange}
          />
        </FormField>
        <FormField
          stretch
          label="KMS key selection"
          description="Your data is encrypted by default with a key that AWS owns and manages for you. To choose a different key, customize your encryption settings."
        >
          <RadioGroup
            value={kmsKey.usesCustomKey ? 'custom' : 'default'}
            items={KEY_CHOICES}
            onChange={({ detail }) =>
              onKmsKeyChange({ ...kmsKey, usesCustomKey: detail.value === 'custom' })
            }
          />
        </FormField>
        {kmsKey.usesCustomKey && (
          <KmsKeyField
            label="AWS KMS key"
            description="Choose an AWS KMS key or enter an ARN."
            value={kmsKey.kmsKeyArn}
            errorText={kmsKeyError}
            onChange={(kmsKeyArn) => onKmsKeyChange({ ...kmsKey, kmsKeyArn })}
          />
        )}
      </SpaceBetween>
    </ExpandableSection>
  );
}
