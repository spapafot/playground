import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { ConsoleRoleField } from '../ConsoleRoleField';
import {
  FILE_SYSTEM_LABELS,
  VOLUME_SIZE_CONSTRAINT,
  type FileSystemType,
  type LaunchVolumeValues,
} from './launch-volume-model';

const INFRASTRUCTURE_ROLE_NAME = 'ecsInfrastructureRole';
const ECS_PRINCIPAL = 'ecs.amazonaws.com';
const FILE_SYSTEM_OPTIONS = Object.entries(FILE_SYSTEM_LABELS).map(([value, label]) => ({
  value,
  label,
}));

interface LaunchVolumeSectionProps {
  volumeName: string;
  values: LaunchVolumeValues;
  sizeError: string | null;
  onChange: (changes: Partial<LaunchVolumeValues>) => void;
}

/** "Volume": the EBS volume each task gets, built without a capture. */
export function LaunchVolumeSection({
  volumeName,
  values,
  sizeError,
  onChange,
}: LaunchVolumeSectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Volume" />}
          description="The task definition leaves this volume to the deployment. ECS creates one EBS volume for each task."
        >
          Volume
        </Header>
      }
    >
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Volume name', value: volumeName },
            { label: 'EBS volume type', value: 'General Purpose SSD (gp3)' },
          ]}
        />
        <FormField
          label="Size (GiB)"
          constraintText={VOLUME_SIZE_CONSTRAINT}
          errorText={sizeError ?? undefined}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={values.sizeInGiB}
            onChange={({ detail }) => onChange({ sizeInGiB: detail.value })}
          />
        </FormField>
        <FormField label="File system type">
          <Select
            selectedOption={{
              value: values.fileSystemType,
              label: FILE_SYSTEM_LABELS[values.fileSystemType],
            }}
            options={FILE_SYSTEM_OPTIONS}
            onChange={({ detail }) =>
              onChange({ fileSystemType: detail.selectedOption.value as FileSystemType })
            }
          />
        </FormField>
        <ConsoleRoleField
          label="Infrastructure role"
          description="ECS creates, attaches and deletes the volume as this role."
          defaultRoleName={INFRASTRUCTURE_ROLE_NAME}
          servicePrincipal={ECS_PRINCIPAL}
          roleArn={values.infrastructureRoleArn}
          onChange={(infrastructureRoleArn) => onChange({ infrastructureRoleArn })}
        />
        <Checkbox
          checked={values.deleteOnTermination}
          description="Without it the volume stays in the account when the task stops."
          onChange={({ detail }) => onChange({ deleteOnTermination: detail.checked })}
        >
          Delete the volume when the task stops
        </Checkbox>
      </SpaceBetween>
    </Container>
  );
}
