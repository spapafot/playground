import Select, { type SelectProps } from '@cloudscape-design/components/select';

import { useIamRoles } from '../users-groups-queries';

/** The value of "No IAM role"; only offered where a role is optional. */
export const NO_ROLE_VALUE = '';

const NO_ROLE_OPTION: SelectProps.Option = { value: NO_ROLE_VALUE, label: 'No IAM role' };

interface RoleSelectProps {
  /** The selected role ARN, or NO_ROLE_VALUE. */
  value: string;
  ariaLabel: string;
  /** Adds "No IAM role" as the first option. */
  allowNone?: boolean;
  invalid?: boolean;
  onChange: (roleArn: string) => void;
}

function findSelectedOption(
  options: readonly SelectProps.Option[],
  value: string,
  allowNone: boolean,
): SelectProps.Option | null {
  if (value === NO_ROLE_VALUE) return allowNone ? NO_ROLE_OPTION : null;
  // A role that is no longer listed still shows by its ARN
  return options.find((option) => option.value === value) ?? { value, label: value };
}

/** Picks an IAM role by ARN from the roles the IAM pages list. */
export function RoleSelect({
  value,
  ariaLabel,
  allowNone = false,
  invalid = false,
  onChange,
}: RoleSelectProps) {
  const roles = useIamRoles();
  const roleOptions: SelectProps.Option[] = (roles.data ?? []).map((role) => ({
    value: role.arn,
    label: role.roleName,
    description: role.arn,
  }));
  const options = allowNone ? [NO_ROLE_OPTION, ...roleOptions] : roleOptions;

  return (
    <Select
      selectedOption={findSelectedOption(options, value, allowNone)}
      options={options}
      placeholder="Choose an IAM role"
      ariaLabel={ariaLabel}
      filteringType="auto"
      invalid={invalid}
      statusType={roles.isPending ? 'loading' : roles.error ? 'error' : 'finished'}
      loadingText="Loading IAM roles"
      errorText={roles.error ? `Failed to load IAM roles: ${roles.error.message}` : undefined}
      recoveryText="Retry"
      onLoadItems={() => {
        if (roles.error) void roles.refetch();
      }}
      empty="No IAM roles"
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? NO_ROLE_VALUE)}
    />
  );
}
