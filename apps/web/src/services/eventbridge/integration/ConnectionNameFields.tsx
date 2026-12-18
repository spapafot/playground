import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { OptionalLabel } from '../components/OptionalLabel';
import { CONNECTION_NAME_CONSTRAINT } from './connection-form-model';

const DESCRIPTION_ROWS = 3;

interface NameValues {
  name: string;
  description: string;
}

interface ConnectionNameFieldsProps {
  values: NameValues;
  errors: { name?: string; description?: string };
  isNameFixed: boolean;
  onChange: (changes: Partial<NameValues>) => void;
}

/** "Connection name" and "Description", on Create connection and on Create API destination. */
export function ConnectionNameFields({
  values,
  errors,
  isNameFixed,
  onChange,
}: ConnectionNameFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Connection name"
        constraintText={isNameFixed ? undefined : CONNECTION_NAME_CONSTRAINT}
        errorText={errors.name}
      >
        <Input
          value={values.name}
          placeholder="Enter connection name"
          disabled={isNameFixed}
          onChange={({ detail }) => onChange({ name: detail.value })}
        />
      </FormField>
      <FormField label={<OptionalLabel>Description</OptionalLabel>} errorText={errors.description}>
        <Textarea
          value={values.description}
          rows={DESCRIPTION_ROWS}
          onChange={({ detail }) => onChange({ description: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}
