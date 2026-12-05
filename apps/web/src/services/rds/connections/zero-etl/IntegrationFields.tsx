import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { identifierError } from '../connections-format';

export const INTEGRATION_NAME_MAX = 63;
const DESCRIPTION_MAX = 1000;
export const TARGET_ARN_MIN = 20;

export interface IntegrationIdentityValues {
  name: string;
  description: string;
}

export function integrationIdentityErrors(values: IntegrationIdentityValues) {
  return {
    name: identifierError(values.name, INTEGRATION_NAME_MAX, 'integration name'),
    description: values.description.length > DESCRIPTION_MAX ? 'Use up to 1,000 characters.' : null,
  };
}

interface IdentitySectionProps {
  values: IntegrationIdentityValues;
  onChange: (changes: Partial<IntegrationIdentityValues>) => void;
  errors: { name: string | null; description: string | null } | null;
}

/** "Integration identifier": name and description. */
export function IntegrationIdentitySection({ values, onChange, errors }: IdentitySectionProps) {
  return (
    <Container header={<Header variant="h2">Integration identifier</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Integration name"
          constraintText="1 to 63 alphanumeric characters or hyphens. First character must be a letter. Can't end with a hyphen or contain two consecutive hyphens."
          errorText={errors?.name}
        >
          <Input value={values.name} onChange={({ detail }) => onChange({ name: detail.value })} />
        </FormField>
        <FormField
          label={
            <>
              Integration description - <i>optional</i>
            </>
          }
          errorText={errors?.description}
        >
          <Textarea
            value={values.description}
            onChange={({ detail }) => onChange({ description: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

interface DataFilterFieldProps {
  value: string;
  onChange: (value: string) => void;
}

export function DataFilterField({ value, onChange }: DataFilterFieldProps) {
  return (
    <FormField
      label={
        <>
          Data filtering options - <i>optional</i>
        </>
      }
      description="Choose the databases and tables to replicate, for example include: mydb.*.* or exclude: mydb.private.*"
    >
      <Textarea value={value} onChange={({ detail }) => onChange(detail.value)} />
    </FormField>
  );
}
