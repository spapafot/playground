import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { RoleSelect } from '../components/RoleSelect';
import {
  GROUP_NAME_CONSTRAINT,
  type GroupErrors,
  type GroupForm,
  PRECEDENCE_CONSTRAINT,
  PRECEDENCE_DESCRIPTION,
  ROLE_DESCRIPTION,
} from './group-form';

interface GroupFormFieldsProps {
  form: GroupForm;
  errors: GroupErrors;
  /** Create group asks for the name; Edit group keeps it. */
  showGroupName: boolean;
  /** The emulator can't remove a group's role, so Edit offers "No IAM role" only without one. */
  allowNoRole: boolean;
  onChange: (changes: Partial<GroupForm>) => void;
}

/** "Group name", "Description - optional", "IAM role - optional", "Precedence - optional". */
export function GroupFormFields({
  form,
  errors,
  showGroupName,
  allowNoRole,
  onChange,
}: GroupFormFieldsProps) {
  return (
    <SpaceBetween size="l">
      {showGroupName && (
        <FormField
          label="Group name"
          constraintText={GROUP_NAME_CONSTRAINT}
          errorText={errors.groupName}
        >
          <Input
            value={form.groupName}
            ariaLabel="Group name"
            onChange={({ detail }) => onChange({ groupName: detail.value })}
          />
        </FormField>
      )}
      <FormField
        label="Description - optional"
        constraintText="Up to 2048 characters."
        errorText={errors.description}
      >
        <Textarea
          value={form.description}
          ariaLabel="Description"
          rows={3}
          onChange={({ detail }) => onChange({ description: detail.value })}
        />
      </FormField>
      <FormField label="IAM role - optional" description={ROLE_DESCRIPTION}>
        <RoleSelect
          value={form.roleArn}
          ariaLabel="IAM role"
          allowNone={allowNoRole}
          onChange={(roleArn) => onChange({ roleArn })}
        />
      </FormField>
      <FormField
        label="Precedence - optional"
        description={PRECEDENCE_DESCRIPTION}
        constraintText={PRECEDENCE_CONSTRAINT}
        errorText={errors.precedence}
      >
        <Input
          type="number"
          inputMode="numeric"
          value={form.precedence}
          ariaLabel="Precedence"
          onChange={({ detail }) => onChange({ precedence: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}
