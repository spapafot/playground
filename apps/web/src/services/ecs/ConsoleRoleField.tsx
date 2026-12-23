import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';

import type { ApiError } from '../../api/client';
import {
  listServiceRoleOptions,
  serviceRolesQueryKey,
  type ServiceRoleOption,
} from '../../components/service-role';

// The EventBridge module lists every role with the services that can assume it
const ROLES_SERVICE_ID = 'eventbridge';

interface ConsoleRoleFieldProps {
  label: string;
  description: string;
  /** The role the console makes and shares, for example ecsEventsRole. */
  defaultRoleName: string;
  /** Only roles that this service can assume are offered. */
  servicePrincipal: string;
  /** null for the default role, which the API makes when it is missing. */
  roleArn: string | null;
  onChange: (roleArn: string | null) => void;
}

/** A role select that starts with the role the console makes for everyone. */
export function ConsoleRoleField({
  label,
  description,
  defaultRoleName,
  servicePrincipal,
  roleArn,
  onChange,
}: ConsoleRoleFieldProps) {
  const controlId = useId();
  const roles = useQuery<ServiceRoleOption[], ApiError>({
    queryKey: serviceRolesQueryKey(ROLES_SERVICE_ID),
    queryFn: () => listServiceRoleOptions(ROLES_SERVICE_ID),
  });
  const defaultOption: SelectProps.Option = {
    value: '',
    label: defaultRoleName,
    description: 'Created when the account does not have it yet',
  };
  const otherRoles = (roles.data ?? [])
    .filter(
      (role) => role.servicePrincipals.includes(servicePrincipal) && role.name !== defaultRoleName,
    )
    .map((role) => ({ value: role.arn, label: role.name }));
  const selectedOption =
    roleArn === null
      ? defaultOption
      : (otherRoles.find((option) => option.value === roleArn) ?? {
          value: roleArn,
          label: roleArn,
        });

  return (
    <FormField label={label} description={description} controlId={controlId}>
      <Select
        controlId={controlId}
        selectedOption={selectedOption}
        options={[defaultOption, ...otherRoles]}
        filteringType="auto"
        statusType={roles.isPending ? 'loading' : roles.error ? 'error' : 'finished'}
        loadingText="Loading roles"
        errorText="The roles could not be loaded."
        recoveryText="Retry"
        onLoadItems={() => {
          if (roles.error) void roles.refetch();
        }}
        onChange={({ detail }) => onChange(detail.selectedOption.value || null)}
      />
    </FormField>
  );
}
