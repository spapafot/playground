import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import {
  listServiceRoleOptions,
  type ServiceRoleOption,
  serviceRolesQueryKey,
} from '../../../components/service-role';
import { resourceHref } from '../../resource-pages';
import type { RoleChoice } from './editor-values';

const SERVICE_ID = 'stepfunctions';
const SERVICE_PRINCIPAL = 'states.amazonaws.com';
const NEW_ROLE: SelectProps.Option = { value: 'new', label: 'Create new role' };
const TYPED_ROLE: SelectProps.Option = { value: 'typed', label: 'Enter a role ARN' };

interface ExecutionRoleFieldProps {
  value: RoleChoice;
  onChange: (value: RoleChoice) => void;
  newRoleName: string;
  errorText?: string;
}

/**
 * The console's role select. It offers the roles that Step Functions can assume, and is not the
 * shared ServiceRoleField because the console has no field for the name of the new role.
 */
export function ExecutionRoleField({
  value,
  onChange,
  newRoleName,
  errorText,
}: ExecutionRoleFieldProps) {
  const roles = useQuery<ServiceRoleOption[], ApiError>({
    queryKey: serviceRolesQueryKey(SERVICE_ID),
    queryFn: () => listServiceRoleOptions(SERVICE_ID),
  });
  const listedRoles = (roles.data ?? [])
    .filter(({ servicePrincipals }) => servicePrincipals.includes(SERVICE_PRINCIPAL))
    .map(({ arn, name }) => ({ value: arn, label: name, description: arn }));
  const roleArn = value.kind === 'new' ? null : value.roleArn;
  const roleHref = roleArn === null ? null : resourceHref(roleArn);

  function selectedOption(): SelectProps.Option {
    if (value.kind === 'new') return NEW_ROLE;
    if (value.kind === 'typed') return TYPED_ROLE;
    const listed = listedRoles.find((option) => option.value === value.roleArn);
    return listed ?? { value: value.roleArn, label: value.roleArn };
  }

  function choose(option: string | undefined): void {
    if (option === undefined || option === NEW_ROLE.value) onChange({ kind: 'new' });
    else if (option === TYPED_ROLE.value) onChange({ kind: 'typed', roleArn: roleArn ?? '' });
    else onChange({ kind: 'listed', roleArn: option });
  }

  return (
    <SpaceBetween size="m">
      <FormField
        label="Execution role"
        description="The IAM role that defines which resources your state machine has permission to access during execution."
        secondaryControl={
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              iconName="refresh"
              formAction="none"
              ariaLabel="Refresh roles"
              loading={roles.isFetching}
              onClick={() => void roles.refetch()}
            />
            {roleHref !== null && (
              <Button
                href={roleHref}
                target="_blank"
                iconName="external"
                iconAlign="right"
                formAction="none"
              >
                View in IAM
              </Button>
            )}
          </SpaceBetween>
        }
      >
        <Select
          selectedOption={selectedOption()}
          options={[
            NEW_ROLE,
            ...(listedRoles.length > 0 ? [{ label: 'Existing roles', options: listedRoles }] : []),
            TYPED_ROLE,
          ]}
          filteringType="auto"
          filteringAriaLabel="Find roles"
          statusType={roles.isPending ? 'loading' : roles.error ? 'error' : 'finished'}
          loadingText="Loading roles"
          errorText="The roles could not be loaded."
          recoveryText="Retry"
          onLoadItems={() => {
            if (roles.error) void roles.refetch();
          }}
          onChange={({ detail }) => choose(detail.selectedOption.value)}
        />
      </FormField>
      {value.kind === 'new' && (
        <Alert type="info" header="An execution role will be created.">
          A new execution role named <i>{newRoleName}</i> will be created. The permissions for the
          actions specified in your state machine will be auto-generated. A later change of the
          definition does not change them.
        </Alert>
      )}
      {value.kind === 'typed' && (
        <FormField label="Role ARN" constraintText="Must be a valid role ARN" errorText={errorText}>
          <Input
            value={value.roleArn}
            onChange={({ detail }) => onChange({ kind: 'typed', roleArn: detail.value.trim() })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
