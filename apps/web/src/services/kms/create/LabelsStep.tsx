import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { TagsEditor } from '../../../components/TagsEditor';
import type { CreateKeyValues, LabelErrors } from './create-key-model';

const ALIAS_HELP_URL = 'https://docs.aws.amazon.com/kms/latest/developerguide/kms-alias.html';
const TAGGING_HELP_URL = 'https://docs.aws.amazon.com/kms/latest/developerguide/tagging-keys.html';

function OptionalHeading({ text }: { text: string }) {
  return (
    <>
      {text}{' '}
      <Box variant="small" display="inline">
        <i>- optional</i>
      </Box>
    </>
  );
}

interface LabelsStepProps {
  values: CreateKeyValues;
  /** Empty until the user has tried to leave the step. */
  errors: Partial<LabelErrors>;
  onChange: (changes: Partial<CreateKeyValues>) => void;
}

/** Captured step 2: one container each for the alias, the description and the tags. */
export function LabelsStep({ values, errors, onChange }: LabelsStepProps) {
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="You can change the alias at any time."
            actions={
              <Link
                external
                href={ALIAS_HELP_URL}
                ariaLabel="Learn more about using aliases, opens in a new tab"
              >
                Learn more
              </Link>
            }
          >
            Alias
          </Header>
        }
      >
        <FormField label="Alias" errorText={errors.alias ?? undefined} stretch>
          <Input
            value={values.alias}
            placeholder="Display name for the key"
            onChange={({ detail }) => onChange({ alias: detail.value })}
          />
        </FormField>
      </Container>
      <Container
        header={
          <Header variant="h2" description="You can change the description at any time.">
            <OptionalHeading text="Description" />
          </Header>
        }
      >
        <FormField label="Description" stretch>
          <Textarea
            value={values.description}
            placeholder="Description of the key"
            onChange={({ detail }) => onChange({ description: detail.value })}
          />
        </FormField>
      </Container>
      <Container
        header={
          <Header variant="h2">
            <OptionalHeading text="Tags" />
          </Header>
        }
      >
        <SpaceBetween size="s">
          <Box>
            You can use tags to categorize and identify your KMS keys and help you track your AWS
            costs. When you add tags to AWS resources, AWS generates a cost allocation report for
            each tag.{' '}
            <Link
              external
              href={TAGGING_HELP_URL}
              ariaLabel="Learn more about tagging keys, opens in a new tab"
            >
              Learn more
            </Link>
          </Box>
          <TagsEditor
            tags={values.tags}
            keyErrors={errors.tags ?? []}
            onChange={(tags) => onChange({ tags })}
            empty="This key has no tags."
            addButtonText="Add tag"
            additionalInfo={(remainingTags) => `You can add up to ${remainingTags} more tags.`}
          />
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
