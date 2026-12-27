import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { DESCRIPTION_CONSTRAINT, NAME_CONSTRAINT } from './flow-form';

interface NameValues {
  name: string;
  description: string;
}

interface FlowNameFieldsProps {
  values: NameValues;
  errors: Partial<NameValues> | null;
  onChange: (changes: Partial<NameValues>) => void;
}

/** "Name" and "Description - optional" of a flow or an alias. */
export function FlowNameFields({
  values: { name, description },
  errors,
  onChange,
}: FlowNameFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Name" constraintText={NAME_CONSTRAINT} errorText={errors?.name}>
        <Input
          value={name}
          placeholder="Enter name"
          onChange={({ detail }) => onChange({ name: detail.value })}
        />
      </FormField>
      <FormField
        label={
          <span>
            Description - <i>optional</i>
          </span>
        }
        constraintText={DESCRIPTION_CONSTRAINT}
        errorText={errors?.description}
      >
        <Textarea
          value={description}
          placeholder="Enter description"
          onChange={({ detail }) => onChange({ description: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}
