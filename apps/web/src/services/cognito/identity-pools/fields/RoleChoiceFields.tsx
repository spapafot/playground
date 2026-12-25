import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { iamPaths } from '../../../iam/iam-paths';
import type { RoleOption } from '../identity-pool-types';
import { useRoleOptions } from '../identity-pools-queries';
import { canCognitoAcquire, roleNameOf, type RoleValueErrors, type RoleValues } from '../role-form';

const TILE_COLUMNS = 2;

function toOption(role: RoleOption): SelectProps.Option {
  return { value: role.arn, label: role.roleName };
}

function toOptionGroups(roles: readonly RoleOption[]): SelectProps.OptionGroup[] {
  return [
    { label: 'Cognito can acquire role', options: roles.filter(canCognitoAcquire).map(toOption) },
    {
      label: 'Additional roles',
      options: roles.filter((role) => !canCognitoAcquire(role)).map(toOption),
    },
  ].filter((group) => group.options.length > 0);
}

interface ExistingRoleFieldProps {
  roleArn: string;
  errorText?: string;
  label: string;
  onChange: (roleArn: string) => void;
}

function ExistingRoleField({ roleArn, errorText, label, onChange }: ExistingRoleFieldProps) {
  const roles = useRoleOptions();
  const roleName = roleNameOf(roleArn);
  return (
    <SpaceBetween size="xs">
      <FormField
        errorText={errorText}
        secondaryControl={
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              iconName="refresh"
              formAction="none"
              ariaLabel={`Refresh roles: ${label}`}
              loading={roles.isFetching}
              onClick={() => void roles.refetch()}
            />
            <Button formAction="none" href={iamPaths.createRole} target="_blank">
              Create new role
            </Button>
          </SpaceBetween>
        }
      >
        <Select
          selectedOption={roleArn ? { value: roleArn, label: roleName } : null}
          options={toOptionGroups(roles.data ?? [])}
          placeholder="Choose an existing role"
          ariaLabel={`Existing role: ${label}`}
          filteringType="auto"
          statusType={roles.isPending ? 'loading' : roles.error ? 'error' : 'finished'}
          loadingText="Loading roles"
          errorText={roles.error ? `Failed to load the roles: ${roles.error.message}` : undefined}
          recoveryText="Retry"
          onLoadItems={() => {
            if (roles.error) void roles.refetch();
          }}
          empty="No roles"
          onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
        />
      </FormField>
      {roleArn && (
        <SpaceBetween size="xxs">
          <Link external href={iamPaths.editTrustPolicy(roleName)}>
            Edit role
          </Link>
          <Link external href={iamPaths.role(roleName)}>
            View role details in IAM
          </Link>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}

interface RoleChoiceFieldsProps {
  /** "Authenticated role" or "Guest role". */
  label: string;
  values: RoleValues;
  errors: RoleValueErrors;
  /** Whether the identity pool is still to be created. */
  isNewPool?: boolean;
  onChange: (values: RoleValues) => void;
}

/** The body of a role's container. A default role also shows PolicyDocument in the footer. */
export function RoleChoiceFields({
  label,
  values,
  errors,
  isNewPool = false,
  onChange,
}: RoleChoiceFieldsProps) {
  return (
    <SpaceBetween size="m">
      <FormField
        label="IAM permissions"
        description="To access other AWS services and resources you need an IAM role. Choose a role with the right permissions."
      >
        <Tiles
          columns={TILE_COLUMNS}
          ariaLabel={`IAM permissions: ${label}`}
          value={values.mode}
          items={[
            { value: 'new', label: 'Create default role' },
            { value: 'existing', label: 'Use another role' },
          ]}
          onChange={({ detail }) =>
            onChange({ ...values, mode: detail.value as RoleValues['mode'] })
          }
        />
      </FormField>
      {values.mode === 'existing' ? (
        <ExistingRoleField
          roleArn={values.roleArn}
          errorText={errors.roleArn}
          label={label}
          onChange={(roleArn) => onChange({ ...values, roleArn })}
        />
      ) : (
        <SpaceBetween size="s">
          <Box>A new role will be created with the necessary permissions.</Box>
          <FormField
            label="Role name"
            constraintText="Maximum 64 characters. Use alphanumeric and +=,.@-_ characters."
            errorText={errors.roleName}
          >
            <Input
              value={values.roleName}
              placeholder="Enter role name"
              onChange={({ detail }) => onChange({ ...values, roleName: detail.value })}
            />
          </FormField>
          <Alert type="info">
            You&apos;re creating an IAM role with initial minimum permissions and a trust
            relationship with your identity pool. After you{' '}
            {isNewPool ? 'create your identity pool' : 'save your changes'}, add permissions in the
            IAM console.
          </Alert>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}
