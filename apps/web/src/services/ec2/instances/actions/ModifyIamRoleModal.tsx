import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { iamPaths } from '../../../iam/iam-paths';
import { instancesApi } from '../instances-api';
import { useInstanceProfiles } from '../instances-queries';
import type { InstanceDetail, InstanceSummary } from '../instances-types';
import { InstanceDetailGate, InstanceSettingModal } from './InstanceSettingModal';
import { useSaveSetting } from './SettingModals';
import { useEditedValue } from '../../shared/use-edited-value';

const HEADER = 'Modify IAM role';
/** The select's value for "no instance profile". */
const NO_ROLE_VALUE = '';
const NO_ROLE_OPTION: SelectProps.Option = { value: NO_ROLE_VALUE, label: 'No IAM role' };

interface ModifyIamRoleModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

function ModifyIamRoleForm({
  instance,
  onDismiss,
}: {
  instance: InstanceDetail;
  onDismiss: () => void;
}) {
  const profiles = useInstanceProfiles();
  const {
    value: profileArn,
    setValue: setProfileArn,
    isChanged,
  } = useEditedValue(instance.iamInstanceProfileArn ?? NO_ROLE_VALUE);
  const save = useSaveSetting(
    (arn: string | null) => instancesApi.setIamInstanceProfile(instance.instanceId, arn),
    {
      success: `Successfully updated the IAM role of ${instance.instanceId}`,
      failure: 'Failed to modify the IAM role',
    },
    onDismiss,
  );
  const options: SelectProps.Option[] = [
    NO_ROLE_OPTION,
    ...(profiles.data ?? []).map((profile) => ({
      value: profile.arn,
      label: profile.instanceProfileName,
      description: profile.roleNames.length > 0 ? profile.roleNames.join(', ') : 'No role',
    })),
  ];

  return (
    <InstanceSettingModal
      header={HEADER}
      instanceId={instance.instanceId}
      submitLabel="Update IAM role"
      submitDisabled={!isChanged}
      loading={save.isPending}
      error={save.error}
      onSubmit={() => save.submit(profileArn === NO_ROLE_VALUE ? null : profileArn)}
      onDismiss={onDismiss}
    >
      <FormField
        label="IAM role"
        description="Select an instance profile to attach to the instance, or No IAM role to remove the current one."
        controlId="instance-iam-role"
        secondaryControl={
          <SpaceBetween direction="horizontal" size="xs" alignItems="center">
            <Button
              iconName="refresh"
              ariaLabel="Refresh IAM role"
              loading={profiles.isFetching && !profiles.isPending}
              onClick={() => void profiles.refetch()}
            />
            <Link href={iamPaths.createServiceRole('ec2')} external>
              Create new IAM role
            </Link>
          </SpaceBetween>
        }
      >
        <Select
          controlId="instance-iam-role"
          filteringType="auto"
          statusType={profiles.isPending ? 'loading' : profiles.error ? 'error' : 'finished'}
          loadingText="Loading instance profiles"
          errorText={profiles.error?.message}
          empty="No instance profiles"
          selectedOption={options.find((option) => option.value === profileArn) ?? null}
          options={options}
          onChange={({ detail }) => setProfileArn(detail.selectedOption.value ?? NO_ROLE_VALUE)}
        />
      </FormField>
    </InstanceSettingModal>
  );
}

export function ModifyIamRoleModal({ instance, onDismiss }: ModifyIamRoleModalProps) {
  return (
    <InstanceDetailGate header={HEADER} instanceId={instance.instanceId} onDismiss={onDismiss}>
      {(detail) => <ModifyIamRoleForm instance={detail} onDismiss={onDismiss} />}
    </InstanceDetailGate>
  );
}
