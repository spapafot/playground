import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { roleNameFromArn } from '../lambda-format';
import { useRoleOptions } from '../lambda-queries';
import './lambda-components.css';

interface ExecutionRolePickerProps {
  /** The chosen role ARN, or "" when none is chosen. */
  roleArn: string;
  onChange: (roleArn: string) => void;
  errorText?: string;
  description?: string;
}

const FUNCTION_ROLE_DESCRIPTION =
  'To access other AWS services and resources your function needs an IAM role. Choose a role with the right permissions for your function.';

/**
 * "Execution role" block of the create and edit pages. Roles come from the IAM module; when its
 * list cannot be read, a role ARN can be typed instead.
 */
export function ExecutionRolePicker({
  roleArn,
  onChange,
  errorText,
  description = FUNCTION_ROLE_DESCRIPTION,
}: ExecutionRolePickerProps) {
  const { data: roles, error, isFetching, refetch } = useRoleOptions();
  const options: SelectProps.Option[] = (roles ?? []).map((role) => ({
    value: role.arn,
    label: role.roleName,
  }));
  const selectedOption = roleArn
    ? (options.find((option) => option.value === roleArn) ?? {
        value: roleArn,
        label: roleNameFromArn(roleArn),
      })
    : null;

  return (
    <SpaceBetween size="s">
      <div>
        <Box variant="h4">Execution role</Box>
        <Box variant="p" color="text-body-secondary">
          {description}
        </Box>
      </div>
      {error ? (
        <SpaceBetween size="s">
          <Alert type="info">
            The role list could not be loaded from IAM. Enter the ARN of an existing role.
          </Alert>
          <FormField label="Role ARN" errorText={errorText}>
            <Input
              value={roleArn}
              placeholder="arn:aws:iam::<account id>:role/my-role"
              ariaLabel="Role ARN"
              onChange={({ detail }) => onChange(detail.value.trim())}
            />
          </FormField>
        </SpaceBetween>
      ) : (
        <FormField errorText={errorText} stretch>
          <div className="lambda-picker-row">
            <div className="lambda-picker-main">
              <Select
                selectedOption={selectedOption}
                options={options}
                placeholder="Choose an existing role"
                filteringType="auto"
                loadingText="Loading roles"
                statusType={isFetching ? 'loading' : 'finished'}
                empty="No roles"
                ariaLabel="Execution role"
                onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
              />
            </div>
            <Button
              iconName="refresh"
              ariaLabel="Refresh roles"
              formAction="none"
              loading={isFetching}
              onClick={() => void refetch()}
            />
          </div>
        </FormField>
      )}
    </SpaceBetween>
  );
}
