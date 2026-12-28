import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ServiceRoleField } from '../components/ServiceRoleField';
import type { CreateAbTestErrors, CreateAbTestForm } from './create-ab-test-form';

export interface CreateAbTestStepProps {
  form: CreateAbTestForm;
  /** Null until the user has tried to leave the step. */
  errors: CreateAbTestErrors | null;
  onChange: (changes: Partial<CreateAbTestForm>) => void;
}

export function AbTestDetailsStep({
  form,
  errors,
  onChange,
  defaultRoleName,
}: CreateAbTestStepProps & { defaultRoleName: string }) {
  // Follows the user, and opens for an error that would otherwise stay hidden
  const hasDescriptionError = Boolean(errors?.description);
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">A/B test details</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="A/B test name"
            constraintText="Start with a letter. Valid characters are a-z, A-Z, 0-9 and _ (underscore). The name can have up to 48 characters and is stored in lower case."
            errorText={errors?.name}
          >
            <Input value={form.name} onChange={({ detail }) => onChange({ name: detail.value })} />
          </FormField>
          <Checkbox
            checked={form.isStarted}
            description="When enabled, the created A/B test is running."
            onChange={({ detail }) => onChange({ isStarted: detail.checked })}
          >
            Enable this A/B test once created
          </Checkbox>
          <ExpandableSection
            key={hasDescriptionError ? 'open' : 'closed'}
            defaultExpanded={hasDescriptionError || form.description !== ''}
            headerText={
              <>
                Additional configurations - <i>optional</i>
              </>
            }
          >
            <FormField
              label="Description"
              constraintText="The description can have up to 200 characters."
              errorText={errors?.description}
            >
              <Input
                value={form.description}
                placeholder="Enter description"
                onChange={({ detail }) => onChange({ description: detail.value })}
              />
            </FormField>
          </ExpandableSection>
        </SpaceBetween>
      </Container>
      <ExpandableSection variant="container" defaultExpanded headerText="Permissions">
        <FormField
          label="IAM Permissions"
          description="Specifies the permissions for this ab-test and the AWS resources that the gateway can access."
          stretch
        >
          <ServiceRoleField
            value={form.role}
            onChange={(role) => onChange({ role })}
            defaultRoleName={defaultRoleName}
            errorText={errors?.role}
          />
        </FormField>
      </ExpandableSection>
    </SpaceBetween>
  );
}
