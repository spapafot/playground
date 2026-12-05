import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import type { AlarmWizardValues, DetailsStepErrors } from './create-alarm-model';

interface DetailsStepProps {
  values: AlarmWizardValues;
  errors: DetailsStepErrors;
  onChange: (changes: Partial<AlarmWizardValues>) => void;
}

/** Step 3 of Create alarm (built without a capture): the alarm's name and description. */
export function DetailsStep({ values, errors, onChange }: DetailsStepProps) {
  return (
    <Container header={<Header variant="h2">Name and description</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Alarm name"
          constraintText="Up to 255 characters. The name cannot be changed later."
          errorText={errors.name}
        >
          <Input
            value={values.name}
            ariaLabel="Alarm name"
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
  );
}
