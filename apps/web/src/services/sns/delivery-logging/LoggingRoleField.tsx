import Autosuggest from '@cloudscape-design/components/autosuggest';
import FormField from '@cloudscape-design/components/form-field';
import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import {
  listServiceRoleOptions,
  type ServiceRoleOption,
  serviceRolesQueryKey,
} from '../../../components/service-role';

const SERVICE_ID = 'sns';
const SNS_PRINCIPAL = 'sns.amazonaws.com';

interface LoggingRoleFieldProps {
  label: string;
  description: string;
  value: string;
  errorText?: string;
  onChange: (roleArn: string) => void;
}

/** A role that Amazon SNS can assume: one of the existing ones, or a typed ARN. */
export function LoggingRoleField({
  label,
  description,
  value,
  errorText,
  onChange,
}: LoggingRoleFieldProps) {
  const {
    data: roles,
    isPending,
    error,
  } = useQuery<ServiceRoleOption[], ApiError>({
    queryKey: serviceRolesQueryKey(SERVICE_ID),
    queryFn: () => listServiceRoleOptions(SERVICE_ID),
  });
  const usableRoles = (roles ?? []).filter((role) =>
    role.servicePrincipals.includes(SNS_PRINCIPAL),
  );

  return (
    <FormField label={label} description={description} errorText={errorText}>
      <Autosuggest
        value={value}
        options={usableRoles.map((role) => ({ value: role.arn, label: role.name }))}
        statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
        loadingText="Loading roles"
        errorText="The roles could not be loaded."
        empty="No roles that trust Amazon SNS"
        enteredTextLabel={(text) => `Use: "${text}"`}
        placeholder="Choose a role or enter its ARN"
        ariaLabel={label}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
