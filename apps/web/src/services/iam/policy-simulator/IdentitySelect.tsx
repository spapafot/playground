import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';

import { useGroups, useRoles, useUsers } from '../iam-queries';

interface IdentitySelectProps {
  arn: string;
  onChange: (arn: string) => void;
  errorText?: string;
}

function toOption(name: string, arn: string): SelectProps.Option {
  return { label: name, value: arn, description: arn };
}

/** The account's users, user groups and roles in one select, grouped by kind. */
export function IdentitySelect({ arn, onChange, errorText }: IdentitySelectProps) {
  const users = useUsers();
  const groups = useGroups();
  const roles = useRoles();
  const options: SelectProps.OptionGroup[] = [
    {
      label: 'Users',
      options: (users.data ?? []).map((user) => toOption(user.userName, user.arn)),
    },
    {
      label: 'User groups',
      options: (groups.data ?? []).map((group) => toOption(group.groupName, group.arn)),
    },
    {
      label: 'Roles',
      options: (roles.data ?? []).map((role) => toOption(role.roleName, role.arn)),
    },
  ];
  const selectedOption =
    options.flatMap((group) => group.options).find((option) => option.value === arn) ??
    // An identity from the URL that is not loaded yet, or no longer exists
    (arn ? { label: arn.slice(arn.indexOf('/') + 1), value: arn } : null);
  const isLoading = users.isPending || groups.isPending || roles.isPending;
  const loadError = users.error ?? groups.error ?? roles.error;
  return (
    <FormField
      label="Identity"
      description="The simulation uses every policy that applies to the identity: its own policies, the policies of its groups, and its permissions boundary."
      errorText={errorText}
    >
      <Select
        selectedOption={selectedOption}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
        options={options}
        placeholder="Choose a user, user group, or role"
        filteringType="auto"
        filteringPlaceholder="Find identities"
        statusType={loadError ? 'error' : isLoading ? 'loading' : 'finished'}
        loadingText="Loading identities"
        errorText={loadError ? 'The identities could not be loaded.' : undefined}
        empty="No users, user groups, or roles"
        invalid={Boolean(errorText)}
      />
    </FormField>
  );
}
