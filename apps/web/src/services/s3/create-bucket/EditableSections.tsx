import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  OBJECT_LOCK_DESCRIPTION,
  VERSIONING_DESCRIPTION,
} from '../properties/property-descriptions';
import { MAX_TAG_COUNT, type TagDraft } from '../../../utils/tags';

const DISABLE_VALUE = 'disable';
const ENABLE_VALUE = 'enable';

function toRadioValue(isEnabled: boolean): string {
  return isEnabled ? ENABLE_VALUE : DISABLE_VALUE;
}

interface ToggleSectionProps {
  isEnabled: boolean;
  onChange: (isEnabled: boolean) => void;
}

interface VersioningSectionProps extends ToggleSectionProps {
  /** Object Lock needs versioning, so the choice is locked to "Enable" while it is on. */
  isLocked: boolean;
}

export function VersioningSection({ isEnabled, isLocked, onChange }: VersioningSectionProps) {
  return (
    <Container
      header={
        <Header variant="h2" description={VERSIONING_DESCRIPTION}>
          Bucket Versioning
        </Header>
      }
    >
      <FormField label="Bucket Versioning">
        <RadioGroup
          value={toRadioValue(isEnabled)}
          ariaLabel="Bucket Versioning"
          items={[
            { value: DISABLE_VALUE, label: 'Disable', disabled: isLocked },
            { value: ENABLE_VALUE, label: 'Enable', disabled: isLocked },
          ]}
          onChange={({ detail }) => onChange(detail.value === ENABLE_VALUE)}
        />
      </FormField>
    </Container>
  );
}

interface TagsSectionProps {
  tags: TagDraft[];
  /** Error per tag row, shown under its key once the form was submitted. */
  tagErrors: Array<string | null>;
  onChange: (tags: TagDraft[]) => void;
}

export function TagsSection({ tags, tagErrors, onChange }: TagsSectionProps) {
  function updateTag(tagIndex: number, change: Partial<TagDraft>): void {
    onChange(tags.map((tag, index) => (index === tagIndex ? { ...tag, ...change } : tag)));
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={
            'You can use bucket tags to analyze, manage and specify permissions for a bucket.'
          }
        >
          Tags - <i>optional</i>
        </Header>
      }
    >
      <AttributeEditor
        items={tags}
        addButtonText="Add new tag"
        removeButtonText="Remove"
        empty="No tags associated with this bucket."
        additionalInfo={`You can add up to ${MAX_TAG_COUNT} tags.`}
        disableAddButton={tags.length >= MAX_TAG_COUNT}
        definition={[
          {
            label: 'Key',
            control: (tag, tagIndex) => (
              <Input
                value={tag.key}
                placeholder="Enter key"
                ariaLabel={`Tag key ${tagIndex + 1}`}
                onChange={({ detail }) => updateTag(tagIndex, { key: detail.value })}
              />
            ),
            errorText: (_tag, tagIndex) => tagErrors[tagIndex] ?? null,
          },
          {
            label: (
              <>
                Value - <i>optional</i>
              </>
            ),
            control: (tag, tagIndex) => (
              <Input
                value={tag.value}
                placeholder="Enter value"
                ariaLabel={`Tag value ${tagIndex + 1}`}
                onChange={({ detail }) => updateTag(tagIndex, { value: detail.value })}
              />
            ),
          },
        ]}
        onAddButtonClick={() => onChange([...tags, { key: '', value: '' }])}
        onRemoveButtonClick={({ detail }) =>
          onChange(tags.filter((_tag, index) => index !== detail.itemIndex))
        }
      />
    </Container>
  );
}

export function AdvancedSettingsSection({ isEnabled, onChange }: ToggleSectionProps) {
  return (
    <ExpandableSection variant="container" headerText="Advanced settings">
      <SpaceBetween size="l">
        <FormField label="Object Lock" description={OBJECT_LOCK_DESCRIPTION}>
          <RadioGroup
            value={toRadioValue(isEnabled)}
            ariaLabel="Object Lock"
            items={[
              { value: DISABLE_VALUE, label: 'Disable' },
              {
                value: ENABLE_VALUE,
                label: 'Enable',
                description:
                  'Permanently allows objects in this bucket to be locked. Additional Object ' +
                  'Lock configuration is required in bucket details after bucket creation to ' +
                  'protect objects in this bucket from being deleted or overwritten.',
              },
            ]}
            onChange={({ detail }) => onChange(detail.value === ENABLE_VALUE)}
          />
        </FormField>
        <Alert type="info">
          Object Lock works only in versioned buckets. Enabling Object Lock automatically enables
          Versioning.
        </Alert>
      </SpaceBetween>
    </ExpandableSection>
  );
}
