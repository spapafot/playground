import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { NameAndDescriptionFields } from '../components/NameAndDescriptionFields';
import { OptionalLabel } from '../components/OptionalLabel';
import { ServiceRoleField } from '../components/ServiceRoleField';
import type { AbTestFormErrors, AbTestFormValues } from './ab-test-form';
import { CandidateFields } from './CandidateFields';
import { EvaluationFields } from './EvaluationFields';

const ALL_TRAFFIC = 100;
const NAME_CONSTRAINT =
  'Start with a letter. Up to 48 letters, numbers and underscores (_). It is stored in lower case.';

interface AbTestFormFieldsProps {
  values: AbTestFormValues;
  /** Shown once the form was submitted. */
  errors: AbTestFormErrors | null;
  onChange: (changes: Partial<AbTestFormValues>) => void;
  defaultRoleName: string;
  /**
   * What is stored. The gateway is fixed, and Start, Pause and Stop are actions of their own.
   */
  stored: AbTestFormValues;
}

function controlShareText(treatmentPercentage: string): string {
  const rest = ALL_TRAFFIC - Number(treatmentPercentage);
  const hasRest = rest > 0 && rest < ALL_TRAFFIC;
  return `From 1 to 99. The control gets ${hasRest ? `the other ${rest}%` : 'the rest'}.`;
}

/** The fields of the edit form. Built without a capture. */
export function AbTestFormFields({
  values,
  errors,
  onChange,
  defaultRoleName,
  stored,
}: AbTestFormFieldsProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">A/B test details</Header>}>
        <SpaceBetween size="l">
          <NameAndDescriptionFields
            values={values}
            errors={
              errors && { name: errors.name ?? null, description: errors.description ?? null }
            }
            onChange={onChange}
            nameConstraint={NAME_CONSTRAINT}
            descriptionConstraint="Up to 200 characters."
          />
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="The gateway whose sessions are divided between the two variants."
          >
            Traffic
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField label="Gateway" constraintText="The gateway can't be changed.">
            <Input value={values.gatewayId} disabled />
          </FormField>
          <FormField
            label={<OptionalLabel>Target path</OptionalLabel>}
            description="Only requests to this path of the gateway take part. Leave it empty for every path."
            constraintText="Up to 500 characters."
            errorText={errors?.targetPath}
          >
            <Input
              value={values.targetPath}
              placeholder="Enter a path"
              onChange={({ detail }) => onChange({ targetPath: detail.value })}
            />
          </FormField>
          <FormField
            label="Traffic for the variant (%)"
            constraintText={controlShareText(values.treatmentPercentage)}
            errorText={errors?.treatmentPercentage}
          >
            <Input
              value={values.treatmentPercentage}
              inputMode="numeric"
              onChange={({ detail }) => onChange({ treatmentPercentage: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="The control is what you use today. The variant is what you want to try."
          >
            Variants
          </Header>
        }
      >
        <ColumnLayout columns={2}>
          <CandidateFields
            variant="Control"
            gatewayId={values.gatewayId}
            value={values.control}
            stored={stored.control}
            onChange={(control) => onChange({ control })}
            errorText={errors?.control}
          />
          <CandidateFields
            variant="Variant"
            gatewayId={values.gatewayId}
            value={values.treatment}
            stored={stored.treatment}
            onChange={(treatment) => onChange({ treatment })}
            errorText={errors?.treatment}
          />
        </ColumnLayout>
      </Container>
      <Container header={<Header variant="h2">Evaluation</Header>}>
        <EvaluationFields
          value={values.evaluation}
          onChange={(evaluation) => onChange({ evaluation })}
          errorText={errors?.evaluation}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="The service role that uses the gateway and the evaluation configurations."
          >
            Permissions
          </Header>
        }
      >
        <ServiceRoleField
          value={values.role}
          onChange={(role) => onChange({ role })}
          defaultRoleName={defaultRoleName}
          errorText={errors?.role}
        />
      </Container>
    </SpaceBetween>
  );
}
