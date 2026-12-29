import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';

import { serviceRolesQueryKey } from '../../../components/service-role';
import { ServiceRoleSelect } from '../../../components/ServiceRoleField';
import { iamPaths } from '../../iam/iam-paths';
import { AGENTCORE_SERVICE_ID, AGENTCORE_SERVICE_PRINCIPAL } from '../agentcore-api';
import './role-permissions.css';
import type { ServiceRoleChoice } from './service-role';

interface RolePermissionsFieldsProps {
  /** "IAM permissions", or what the console calls the role of this resource. */
  heading?: string;
  role: ServiceRoleChoice;
  defaultRoleName: string;
  errorText: string | null | undefined;
  onChange: (role: ServiceRoleChoice) => void;
}

function ExistingRole({
  roleArn,
  errorText,
  onChange,
}: Pick<RolePermissionsFieldsProps, 'errorText'> & {
  roleArn: string | null;
  onChange: (roleArn: string | null) => void;
}) {
  const queryClient = useQueryClient();
  const queryKey = serviceRolesQueryKey(AGENTCORE_SERVICE_ID);
  const isFetching = useIsFetching({ queryKey }) > 0;
  return (
    <div className="agentcore-existing-role">
      <div className="agentcore-existing-role__select">
        <ServiceRoleSelect
          roleArn={roleArn}
          onChange={onChange}
          errorText={errorText}
          isLabelHidden
          placeholder="Choose an existing role"
          serviceId={AGENTCORE_SERVICE_ID}
          servicePrincipal={AGENTCORE_SERVICE_PRINCIPAL}
        />
      </div>
      <div className="agentcore-existing-role__actions">
        <Button
          formAction="none"
          iconName="refresh"
          ariaLabel="Refresh roles"
          loading={isFetching}
          onClick={() => void queryClient.invalidateQueries({ queryKey })}
        />
        <Button formAction="none" href={iamPaths.createRole} target="_blank">
          Create new role
        </Button>
      </div>
    </div>
  );
}

/** "Create default role" with the console's name, or "Use another role" of the account. */
export function RolePermissionsFields({
  heading = 'IAM permissions',
  role,
  defaultRoleName,
  errorText,
  onChange,
}: RolePermissionsFieldsProps) {
  return (
    <SpaceBetween size="s">
      <SpaceBetween size="xxs">
        <Header variant="h3">{heading}</Header>
        <FormField description="To access other AWS services and resources you need an IAM role. Choose a role with the right permissions.">
          <div className="agentcore-role-tiles">
            <Tiles
              ariaLabel={heading}
              columns={2}
              value={role.mode}
              onChange={({ detail }) =>
                onChange(
                  detail.value === 'new'
                    ? { mode: 'new', roleName: defaultRoleName }
                    : { mode: 'existing', roleArn: null },
                )
              }
              items={[
                { value: 'new', label: 'Create default role' },
                { value: 'existing', label: 'Use another role' },
              ]}
            />
          </div>
        </FormField>
      </SpaceBetween>
      {role.mode === 'new' ? (
        <SpaceBetween size="s">
          <div>A new role will be created with the necessary permissions.</div>
          <FormField
            label="Role name"
            constraintText="Maximum 64 characters. Use alphanumeric and +=,.@-_ characters."
            errorText={errorText}
          >
            <Input
              value={role.roleName}
              placeholder="Enter role name"
              invalid={Boolean(errorText)}
              onChange={({ detail }) => onChange({ mode: 'new', roleName: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      ) : (
        <ExistingRole
          roleArn={role.roleArn}
          errorText={errorText}
          onChange={(roleArn) => onChange({ mode: 'existing', roleArn })}
        />
      )}
    </SpaceBetween>
  );
}
