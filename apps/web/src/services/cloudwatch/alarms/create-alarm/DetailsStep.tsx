import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { TagsEditor } from '../../../../components/TagsEditor';
import type { AlarmWizardValues, DetailsStepErrors } from './create-alarm-model';

interface DetailsStepProps {
  values: AlarmWizardValues;
  errors: DetailsStepErrors;
  /** An edit keeps the name, and leaves the tags to the alarm's Tags tab. */
  isEdit: boolean;
  onChange: (changes: Partial<AlarmWizardValues>) => void;
}

/** Step 3 of Create alarm (built without a capture): name, description and tags. */
export function DetailsStep({ values, errors, isEdit, onChange }: DetailsStepProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Name and description</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Alarm name"
            constraintText={
              isEdit
                ? 'The name of an alarm cannot be changed.'
                : 'Up to 255 characters. The name cannot be changed later.'
            }
            errorText={errors.name}
          >
            <Input
              value={values.name}
              ariaLabel="Alarm name"
              disabled={isEdit}
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
          <FormField
            label={
              <>
                Alarm description - <i>optional</i>
              </>
            }
            constraintText="Up to 1024 characters."
            errorText={errors.description}
          >
            <Textarea
              value={values.description}
              ariaLabel="Alarm description"
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      {!isEdit && (
        <Container
          header={
            <Header
              variant="h2"
              description="A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value."
            >
              Tags - <i>optional</i>
            </Header>
          }
        >
          <TagsEditor
            tags={values.tags}
            keyErrors={errors.tags ?? []}
            empty="No tags are associated with this alarm."
            onChange={(tags) => onChange({ tags })}
          />
        </Container>
      )}
    </SpaceBetween>
  );
}
