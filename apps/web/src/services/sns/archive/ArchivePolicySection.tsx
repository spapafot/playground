import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import { InfoLink } from '../../../components/InfoLink';
import { OptionalHeading } from '../topic-form/OptionalHeading';
import type { TopicFormSectionProps } from '../topic-form/topic-form-types';
import { ARCHIVE_RETENTION_CONSTRAINT } from './archive-policy';

/** FIFO topics only. The retention field is built without a capture. */
export function ArchivePolicySection({ mode, values, errors, onChange }: TopicFormSectionProps) {
  return (
    <ExpandableSection
      variant="container"
      headingTagOverride="h2"
      defaultExpanded={mode === 'edit'}
      headerText={<OptionalHeading text="Archive policy" />}
      headerInfo={<InfoLink topic="Archive policy" />}
      headerDescription={
        'This policy tells Amazon SNS how long to store your messages so that they can be resent ' +
        'to a subscription. By default, Amazon SNS does not retain your messages.'
      }
    >
      <SpaceBetween size="l">
        <Toggle
          checked={values.archiveEnabled}
          description="Activate archive policy and select the desired retention period."
          onChange={({ detail }) => onChange({ archiveEnabled: detail.checked })}
        >
          Archive policy
        </Toggle>
        {values.archiveEnabled && (
          <FormField
            label="Retention period (days)"
            description="How long Amazon SNS keeps the messages. A topic with an active archive policy can't be deleted."
            constraintText={ARCHIVE_RETENTION_CONSTRAINT}
            errorText={errors.fields.archiveRetentionDays}
          >
            <Input
              value={values.archiveRetentionDays}
              inputMode="numeric"
              onChange={({ detail }) => onChange({ archiveRetentionDays: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </ExpandableSection>
  );
}
