import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { LaunchTemplateFields } from '../GroupFields';
import type { AsgWizardValues, LaunchTemplateErrors } from './asg-wizard-model';

interface LaunchTemplateStepProps {
  values: AsgWizardValues;
  errors: LaunchTemplateErrors;
  onChange: (changes: Partial<AsgWizardValues>) => void;
}

/** Step 1, as captured: the group name and the launch template with its version. */
export function LaunchTemplateStep({ values, errors, onChange }: LaunchTemplateStepProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Name</Header>}>
        <FormField
          label="Auto Scaling group name"
          description="Enter a name to identify the group."
          constraintText="Must be unique to this account in the current Region and no more than 255 characters."
          errorText={errors.name}
        >
          <Input
            value={values.name}
            invalid={Boolean(errors.name)}
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
      </Container>
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Launch template" />}>
            Launch template
          </Header>
        }
      >
        <LaunchTemplateFields
          launchTemplateId={values.launchTemplateId}
          version={values.launchTemplateVersion}
          errorText={errors.launchTemplateId}
          versionErrorText={errors.launchTemplateVersion}
          onChange={(launchTemplateId, launchTemplateVersion) =>
            onChange({ launchTemplateId, launchTemplateVersion })
          }
        />
      </Container>
    </SpaceBetween>
  );
}
