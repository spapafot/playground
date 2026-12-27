import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { NameAndDescriptionFields } from '../components/NameAndDescriptionFields';
import { OptionalLabel } from '../components/OptionalLabel';
import { ResourceSelectField } from '../components/ResourceSelectField';
import { ServiceRoleField } from '../components/ServiceRoleField';
import { useGateways } from '../tools/tools-queries';
import { type AbTestFormErrors, type AbTestFormValues, withGateway } from './ab-test-form';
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
   * On the edit form, what is stored. There the gateway is fixed, and Start, Pause and Stop are
   * actions of their own.
   */
  stored?: AbTestFormValues;
}

function GatewayField({ values, errors, onChange, stored }: AbTestFormFieldsProps) {
  const query = useGateways();
  if (stored) {
    return (
      <FormField label="Gateway" constraintText="The gateway can't be changed.">
        <Input value={values.gatewayId} disabled />
      </FormField>
    );
  }
  return (
    <ResourceSelectField
      label="Gateway"
      resourceLabel="gateways"
      placeholder="Choose a gateway"
      query={query}
      toOption={({ id, name }) => ({ value: id, label: name, description: id })}
      value={values.gatewayId}
      onChange={(gatewayId) => onChange(withGateway(values, gatewayId))}
      errorText={errors?.gatewayId}
    />
  );
}

function controlShareText(treatmentPercentage: string): string {
  const rest = ALL_TRAFFIC - Number(treatmentPercentage);
  const hasRest = rest > 0 && rest < ALL_TRAFFIC;
  return `From 1 to 99. The control gets ${hasRest ? `the other ${rest}%` : 'the rest'}.`;
}

/** Built without a capture. */
export function AbTestFormFields(props: AbTestFormFieldsProps) {
  const { values, errors, onChange, defaultRoleName, stored } = props;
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
          {!stored && (
            <Checkbox
              checked={values.isStarted}
              onChange={({ detail }) => onChange({ isStarted: detail.checked })}
            >
              Start the A/B test after it is created
            </Checkbox>
          )}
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
          <GatewayField {...props} />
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
            label="Traffic for the treatment (%)"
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
            description="The control is what you use today. The treatment is what you want to try."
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
            stored={stored?.control}
            onChange={(control) => onChange({ control })}
            errorText={errors?.control}
          />
          <CandidateFields
            variant="Treatment"
            gatewayId={values.gatewayId}
            value={values.treatment}
            stored={stored?.treatment}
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
