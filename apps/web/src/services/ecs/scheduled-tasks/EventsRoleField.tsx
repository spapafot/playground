import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';

import type { ApiError } from '../../../api/client';
import {
  listServiceRoleOptions,
  serviceRolesQueryKey,
  type ServiceRoleOption,
} from '../../../components/service-role';
import { EVENTS_ROLE_NAME } from './scheduled-task-model';

const EVENTBRIDGE_SERVICE_ID = 'eventbridge';
const EVENTS_PRINCIPAL = 'events.amazonaws.com';
const EVENTS_ROLE_OPTION: SelectProps.Option = {
  value: '',
  label: EVENTS_ROLE_NAME,
  description: 'Created when the account does not have it yet',
};

interface EventsRoleFieldProps {
  /** null for ecsEventsRole. */
  roleArn: string | null;
  onChange: (roleArn: string | null) => void;
}

/** The role EventBridge starts the tasks with: ecsEventsRole, or another one it can assume. */
export function EventsRoleField({ roleArn, onChange }: EventsRoleFieldProps) {
  const controlId = useId();
  const roles = useQuery<ServiceRoleOption[], ApiError>({
    queryKey: serviceRolesQueryKey(EVENTBRIDGE_SERVICE_ID),
    queryFn: () => listServiceRoleOptions(EVENTBRIDGE_SERVICE_ID),
  });
  const otherRoles = (roles.data ?? [])
    .filter(
      (role) => role.servicePrincipals.includes(EVENTS_PRINCIPAL) && role.name !== EVENTS_ROLE_NAME,
    )
    .map((role) => ({ value: role.arn, label: role.name }));
  const selectedOption =
    roleArn === null
      ? EVENTS_ROLE_OPTION
      : (otherRoles.find((option) => option.value === roleArn) ?? {
          value: roleArn,
          label: roleArn,
        });

  return (
    <FormField
      label="EventBridge IAM role for this target"
      description="EventBridge starts the tasks as this role."
      controlId={controlId}
    >
      <Select
        controlId={controlId}
        selectedOption={selectedOption}
        options={[EVENTS_ROLE_OPTION, ...otherRoles]}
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
