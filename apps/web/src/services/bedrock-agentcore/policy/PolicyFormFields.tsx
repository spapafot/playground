import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { NameAndDescriptionFields } from '../components/NameAndDescriptionFields';
import {
  DESCRIPTION_CONSTRAINT,
  NAME_CONSTRAINT,
  type PolicyFormErrors,
  type PolicyFormValues,
  STATEMENT_CONSTRAINT,
} from './policy-form';
import { ENFORCEMENT_MODE_LABELS } from './policy-format';
import type { EnforcementMode } from './policy-types';

const STATEMENT_ROWS = 10;
const STATEMENT_EXAMPLE = `permit(
  principal,
  action == AgentCore::Action::"<target>___<tool>",
  resource == AgentCore::Gateway::"<gateway ARN>"
);`;

interface PolicyFormFieldsProps {
  values: PolicyFormValues;
  onChange: (changes: Partial<PolicyFormValues>) => void;
  /** Shown once the form was submitted. */
  errors: PolicyFormErrors | null;
  isEdit?: boolean;
}

/** Built without a capture: the containers of Create policy and Edit policy. */
export function PolicyFormFields({
  values,
  onChange,
  errors,
  isEdit = false,
}: PolicyFormFieldsProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Policy details</Header>}>
        <SpaceBetween size="l">
          <NameAndDescriptionFields
            values={values}
            onChange={onChange}
            errors={errors}
            nameConstraint={NAME_CONSTRAINT}
            descriptionConstraint={DESCRIPTION_CONSTRAINT}
            isNameReadOnly={isEdit}
          />
          <FormField label="Enforcement mode">
            <RadioGroup
              ariaLabel="Enforcement mode"
              value={values.enforcementMode}
              onChange={({ detail }) =>
                onChange({ enforcementMode: detail.value as EnforcementMode })
              }
              items={[
                {
                  value: 'ACTIVE',
                  label: ENFORCEMENT_MODE_LABELS.ACTIVE,
                  description: 'The policy takes part in the decisions of the policy engine.',
                },
                {
                  value: 'LOG_ONLY',
                  label: ENFORCEMENT_MODE_LABELS.LOG_ONLY,
                  description:
                    'Collect data on how the policy affects your application before you switch it to Active.',
                },
              ]}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="A Cedar statement that permits or forbids calls of agents to tools."
          >
            Policy statement
          </Header>
        }
      >
        <FormField
          label="Cedar statement"
          description="Name a gateway as the resource, or all of them with: resource is AgentCore::Gateway. The emulator refuses only a statement for any resource and checks nothing else."
          constraintText={STATEMENT_CONSTRAINT}
          errorText={errors?.statement}
          stretch
        >
          <Textarea
            value={values.statement}
            rows={STATEMENT_ROWS}
            spellcheck={false}
            placeholder={STATEMENT_EXAMPLE}
            onChange={({ detail }) => onChange({ statement: detail.value })}
          />
        </FormField>
      </Container>
    </SpaceBetween>
  );
}
