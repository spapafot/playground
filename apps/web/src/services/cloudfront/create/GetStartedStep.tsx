import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import type { CreateValues, GetStartedErrors } from './create-form';

/** One of the 50 tags of a distribution is its name. */
const MAX_TAGS = 49;

interface GetStartedStepProps {
  values: CreateValues;
  errors: GetStartedErrors;
  onChange: (changes: Partial<CreateValues>) => void;
}

export function GetStartedStep({ values, errors, onChange }: GetStartedStepProps) {
  const [isTagsOpen, setIsTagsOpen] = useState(false);
  const hasTagError = errors.tags.some((error) => error !== null);
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Distribution options" />}>
            Distribution options
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="Distribution name"
            description="Name will be stored as a tag on the resource. You can change the name, or more tags, later."
            errorText={errors.name}
          >
            <Input
              value={values.name}
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
          <FormField
            label={
              <span>
                Description - <i>optional</i>
              </span>
            }
            errorText={errors.description}
          >
            <Input
              value={values.description}
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <ExpandableSection
        variant="container"
        headerText="Tags - optional"
        expanded={isTagsOpen || hasTagError}
        onChange={({ detail }) => setIsTagsOpen(detail.expanded)}
      >
        <TagsEditor
          tags={values.tags}
          keyErrors={errors.tags}
          maxTags={MAX_TAGS}
          onChange={(tags) => onChange({ tags })}
        />
      </ExpandableSection>
    </SpaceBetween>
  );
}
