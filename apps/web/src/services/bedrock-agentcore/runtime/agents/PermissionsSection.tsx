import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { ServiceRoleSelect } from '../../../../components/ServiceRoleField';
import { AGENTCORE_SERVICE_ID, AGENTCORE_SERVICE_PRINCIPAL } from '../../agentcore-api';
import type { ServiceRoleChoice } from '../../components/service-role';
import { FormSection } from './FormSection';

interface PermissionsSectionProps {
  role: ServiceRoleChoice;
  defaultRoleName: string;
  errorText: string | null | undefined;
  onChange: (role: ServiceRoleChoice) => void;
}

/** "Permissions": a new role with the console's name, or one of the account. */
export function PermissionsSection({
  role,
  defaultRoleName,
  errorText,
  onChange,
}: PermissionsSectionProps) {
  return (
    <FormSection
      header="Permissions"
      description="Configure IAM permissions for resource access and encryption."
      hasError={Boolean(errorText)}
    >
      <SpaceBetween size="m">
        <FormField
          label="IAM permissions"
          description="To access other AWS services and resources you need an IAM role. Choose a role with the right permissions."
        >
          <Tiles
            ariaLabel="IAM permissions"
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
        </FormField>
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
          <ServiceRoleSelect
            roleArn={role.roleArn}
            onChange={(roleArn) => onChange({ mode: 'existing', roleArn })}
            errorText={errorText}
            serviceId={AGENTCORE_SERVICE_ID}
            servicePrincipal={AGENTCORE_SERVICE_PRINCIPAL}
          />
        )}
      </SpaceBetween>
    </FormSection>
  );
}
