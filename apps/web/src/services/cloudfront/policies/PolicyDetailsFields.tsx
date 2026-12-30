import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { PolicyBase, PolicyKind } from '../cloudfront-types';
import type { PolicyErrors } from './policy-form';
import { POLICY_KINDS } from './policy-kinds';

export interface PolicyFieldsProps<Values> {
  values: Values;
  /** The stored values. Nothing for a new policy. */
  opened?: Values;
  errors: PolicyErrors;
  onChange: (changes: Partial<Values>) => void;
}

/** The container "Details" of all three forms. */
export function PolicyDetailsFields({
  kind,
  values,
  errors,
  onChange,
}: PolicyFieldsProps<PolicyBase> & { kind: PolicyKind }) {
  const { label } = POLICY_KINDS[kind];
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Name"
          description={`Enter a name for the ${label}.`}
          errorText={errors.name}
        >
          <Input value={values.name} onChange={({ detail }) => onChange({ name: detail.value })} />
        </FormField>
        <FormField
          label={
            <span>
              Description - <i>optional</i>
            </span>
          }
          description={`Enter a description for the ${label}.`}
          errorText={errors.description}
        >
          <Input
            value={values.description}
            onChange={({ detail }) => onChange({ description: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
