import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../api/client';
import { DEFAULT_ACCOUNT_ID } from '../config';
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

interface ServiceRoleSelectProps extends Pick<
  ServiceRoleFieldProps,
  'errorText' | 'serviceId' | 'servicePrincipal'
> {
  roleArn: string | null;
  onChange: (roleArn: string | null) => void;
  /** For a form whose console shows no label. Assistive technology still gets it. */
  isLabelHidden?: boolean;
  placeholder?: string;
}

const ROLE_LABEL = 'Service role';

const OWN_ROLE_PATTERN = new RegExp(`^arn:[^:]+:iam::${DEFAULT_ACCOUNT_ID}:role/`);

/** The roles of the account, those that the service can assume first. */
export function ServiceRoleSelect({
  roleArn,
  onChange,
  errorText,
  serviceId,
  servicePrincipal,
  isLabelHidden = false,
  placeholder = 'Choose a service role',
}: ServiceRoleSelectProps) {
  const {
    data: roles,
    isPending,
    isSuccess,
    isFetching,
    isFetchedAfterMount,
    error,
  } = useQuery<ServiceRoleOption[], ApiError>({
    queryKey: serviceRolesQueryKey(serviceId),
    queryFn: () => listServiceRoleOptions(serviceId),
  });
  const sortedRoles = [...(roles ?? [])].sort(
    (first, second) =>
      Number(second.servicePrincipals.includes(servicePrincipal)) -
      Number(first.servicePrincipals.includes(servicePrincipal)),
  );

  function describeRole(arn: string): string {
    const listed = roles?.find((role) => role.arn === arn);
    if (listed) return listed.name;
    const name = arn.split('/').at(-1) ?? arn;
    // The API lists every role of this account, so one that is missing was deleted. A list from
    // before the form was opened can be older than the role.
    const isListCurrent = isSuccess && isFetchedAfterMount && !isFetching;
    return isListCurrent && OWN_ROLE_PATTERN.test(arn) ? `${name} (deleted)` : name;
  }

  return (
    <FormField label={isLabelHidden ? undefined : ROLE_LABEL} errorText={errorText}>
      <Select
        ariaLabel={isLabelHidden ? ROLE_LABEL : undefined}
        selectedOption={roleArn ? { value: roleArn, label: describeRole(roleArn) } : null}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? null)}
        options={sortedRoles.map((role) => ({
          value: role.arn,
          label: role.name,
          description: role.servicePrincipals.join(', ') || undefined,
        }))}
        placeholder={placeholder}
        statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
        loadingText="Loading roles"
        errorText="The roles could not be loaded."
        empty="No roles"
        filteringType="auto"
      />
    </FormField>
  );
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
        <ServiceRoleSelect
          roleArn={value.roleArn}
          onChange={(roleArn) => onChange({ mode: 'existing', roleArn })}
          errorText={errorText}
          serviceId={serviceId}
          servicePrincipal={servicePrincipal}
        />
      )}
    </SpaceBetween>
  );
}
