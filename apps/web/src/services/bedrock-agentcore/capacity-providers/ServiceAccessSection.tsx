import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ServiceRoleSelect } from '../../../components/ServiceRoleField';
import { AGENTCORE_SERVICE_ID, AGENTCORE_SERVICE_PRINCIPAL } from '../agentcore-api';
import { CollapsibleSection } from '../components/CollapsibleSection';
import type { CapacitySectionProps } from './capacity-form';
import { useInstanceProfileOptions } from './launch-options';
import { SuggestField } from '../components/SuggestField';

interface ServiceAccessSectionProps extends CapacitySectionProps {
  defaultRoleName: string;
}

/** "Service access": the profile of the instances and the role that manages them. */
export function ServiceAccessSection({
  values,
  errors,
  defaultRoleName,
  onChange,
}: ServiceAccessSectionProps) {
  const instanceProfiles = useInstanceProfileOptions();
  const { role, launch } = values;
  return (
    <CollapsibleSection
      header="Service access"
      hasError={Boolean(errors?.role ?? errors?.launch.instanceProfileArn)}
    >
      <SpaceBetween size="l">
        <SuggestField
          label="Instance profile"
          isOptional
          description="An instance profile is an IAM container that attaches an IAM role to your compute instance, granting the permissions needed to access AWS resources."
          placeholder="Choose an instance profile or enter its ARN"
          value={launch.instanceProfileArn}
          query={instanceProfiles}
          errorText={errors?.launch.instanceProfileArn}
          onChange={(value) =>
            onChange({ launch: { ...launch, instanceProfileArn: value.trim() } })
          }
        />
        <FormField
          label="Infrastructure role"
          description="This role is used to manage EC2 instances on your behalf."
        >
          <RadioGroup
            ariaLabel="Infrastructure role"
            value={role.mode}
            items={[
              { value: 'existing', label: 'Use an existing service role' },
              { value: 'new', label: 'Create a new service role' },
            ]}
            onChange={({ detail }) =>
              onChange({
                role:
                  detail.value === 'new'
                    ? { mode: 'new', roleName: defaultRoleName }
                    : { mode: 'existing', roleArn: null },
              })
            }
          />
        </FormField>
        {role.mode === 'new' ? (
          <FormField label="Service role" errorText={errors?.role}>
            <Input
              value={role.roleName}
              onChange={({ detail }) => onChange({ role: { mode: 'new', roleName: detail.value } })}
            />
          </FormField>
        ) : (
          <ServiceRoleSelect
            roleArn={role.roleArn}
            onChange={(roleArn) => onChange({ role: { mode: 'existing', roleArn } })}
            errorText={errors?.role}
            serviceId={AGENTCORE_SERVICE_ID}
            servicePrincipal={AGENTCORE_SERVICE_PRINCIPAL}
          />
        )}
      </SpaceBetween>
    </CollapsibleSection>
  );
}
