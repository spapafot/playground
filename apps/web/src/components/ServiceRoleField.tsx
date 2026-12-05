import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../api/client';
import {
  listServiceRoleOptions,
  type ServiceRoleChoice,
  type ServiceRoleOption,
  serviceRolesQueryKey,
} from './service-role';

export interface ServiceRoleFieldProps {
  value: ServiceRoleChoice;
  onChange: (value: ServiceRoleChoice) => void;
  /** The name the "new role" option starts with, see suggestRoleName. */
  defaultRoleName: string;
  /** Shown once the form was submitted. */
  errorText?: string | null;
  /** The API module that lists and creates the roles, for example "bedrock". */
  serviceId: string;
  /** Roles this principal can assume are listed first, for example bedrock.amazonaws.com. */
  servicePrincipal: string;
}

/** "Create and use a new service role" or "Use an existing service role". */
export function ServiceRoleField({
  value,
  onChange,
  defaultRoleName,
  errorText,
  serviceId,
  servicePrincipal,
}: ServiceRoleFieldProps) {
  const {
    data: roles,
    isPending,
    error,
  } = useQuery<ServiceRoleOption[], ApiError>({
    queryKey: serviceRolesQueryKey(serviceId),
    queryFn: () => listServiceRoleOptions(serviceId),
    enabled: value.mode === 'existing',
  });
  const sortedRoles = [...(roles ?? [])].sort(
    (first, second) =>
      Number(second.servicePrincipals.includes(servicePrincipal)) -
      Number(first.servicePrincipals.includes(servicePrincipal)),
  );
  const selectedRole = sortedRoles.find(
    (role) => role.arn === (value.mode === 'existing' ? value.roleArn : null),
  );

  return (
    <SpaceBetween size="m">
      <RadioGroup
        ariaLabel="Service role"
        value={value.mode}
        onChange={({ detail }) =>
          onChange(
            detail.value === 'new'
              ? { mode: 'new', roleName: defaultRoleName }
              : { mode: 'existing', roleArn: null },
          )
        }
        items={[
          { value: 'new', label: 'Create and use a new service role' },
          { value: 'existing', label: 'Use an existing service role' },
        ]}
      />
      {value.mode === 'new' ? (
        <FormField
          label="Service role name"
          constraintText="Up to 64 letters, numbers and the characters + = , . @ _ -"
          errorText={errorText}
        >
          <Input
            value={value.roleName}
            onChange={({ detail }) => onChange({ mode: 'new', roleName: detail.value })}
          />
        </FormField>
      ) : (
        <FormField label="Service role" errorText={errorText}>
          <Select
            selectedOption={
              selectedRole ? { value: selectedRole.arn, label: selectedRole.name } : null
            }
            onChange={({ detail }) =>
              onChange({ mode: 'existing', roleArn: detail.selectedOption.value ?? null })
            }
            options={sortedRoles.map((role) => ({
              value: role.arn,
              label: role.name,
              description: role.servicePrincipals.join(', ') || undefined,
            }))}
            placeholder="Choose a service role"
            statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
            loadingText="Loading roles"
            errorText="The roles could not be loaded."
            empty="No roles"
            filteringType="auto"
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
