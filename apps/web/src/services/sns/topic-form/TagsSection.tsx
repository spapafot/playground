import Box from '@cloudscape-design/components/box';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TagsEditor } from '../../../components/TagsEditor';
import { OptionalHeading } from './OptionalHeading';
import type { TopicFormSectionProps } from './topic-form-types';

const TAGS_DOCUMENTATION_URL = 'https://docs.aws.amazon.com/sns/latest/dg/sns-tags.html';

export function TagsSection({ mode, values, errors, onChange }: TopicFormSectionProps) {
  return (
    <ExpandableSection
      variant="container"
      headingTagOverride="h2"
      defaultExpanded={mode === 'edit'}
      headerText={<OptionalHeading text="Tags" />}
      headerDescription={
        'A tag is a metadata label that you can assign to an Amazon SNS topic. Each tag ' +
        'consists of a key and an optional value. You can use tags to search and filter your ' +
        'topics and track your costs.'
      }
    >
      <SpaceBetween size="m">
        {/* The header description only takes text, so its "Learn more" link sits here. */}
        <Box variant="small">
          <Link href={TAGS_DOCUMENTATION_URL} external variant="primary" fontSize="inherit">
            Learn more
          </Link>
        </Box>
        <TagsEditor
          tags={values.tags}
          keyErrors={errors.tagKeys}
          onChange={(tags) => onChange({ tags })}
        />
      </SpaceBetween>
    </ExpandableSection>
  );
}
