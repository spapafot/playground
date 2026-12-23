import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  LAUNCH_TYPE_LABELS,
  type EcsTask,
  type EcsTaskDraft,
  type EcsTaskErrors,
} from './ecs-task-model';

/** A Select value is a string, so a missing launch type is the empty one. */
const NO_LAUNCH_TYPE = '';
const LAUNCH_TYPE_OPTIONS = [
  { value: 'FARGATE', label: LAUNCH_TYPE_LABELS.FARGATE },
  { value: 'EC2', label: LAUNCH_TYPE_LABELS.EC2 },
  {
    value: NO_LAUNCH_TYPE,
    label: 'Not set',
    description: 'The capacity provider strategy of the target or of its cluster applies.',
  },
];
const EXTERNAL_OPTION = { value: 'EXTERNAL', label: LAUNCH_TYPE_LABELS.EXTERNAL };
const TASK_DEFINITION_PLACEHOLDER = 'arn:aws:ecs:us-east-1:000000000000:task-definition/my-task:1';

interface EcsTaskFieldsProps {
  value: EcsTaskDraft;
  errors: EcsTaskErrors;
  onChange: (value: EcsTaskDraft) => void;
}

/** What to run on the cluster that is the target of a rule or a schedule. */
export function EcsTaskFields({ value, errors, onChange }: EcsTaskFieldsProps) {
  // Only a target that has it already shows the launch type of on-premises instances
  const launchTypeOptions =
    value.launchType === 'EXTERNAL'
      ? [...LAUNCH_TYPE_OPTIONS, EXTERNAL_OPTION]
      : LAUNCH_TYPE_OPTIONS;
  return (
    <SpaceBetween size="l">
      <FormField
        label="Task definition"
        description="Enter the ARN of the task definition, with its revision."
        errorText={errors.taskDefinitionArn}
      >
        <Input
          value={value.taskDefinitionArn}
          placeholder={TASK_DEFINITION_PLACEHOLDER}
          onChange={({ detail }) => onChange({ ...value, taskDefinitionArn: detail.value })}
        />
      </FormField>
      <FormField label="Count" errorText={errors.taskCount}>
        <Input
          type="number"
          inputMode="numeric"
          value={value.taskCount}
          onChange={({ detail }) => onChange({ ...value, taskCount: detail.value })}
        />
      </FormField>
      <FormField label="Launch type">
        <Select
          selectedOption={
            launchTypeOptions.find(
              (option) => option.value === (value.launchType ?? NO_LAUNCH_TYPE),
            ) ?? null
          }
          options={launchTypeOptions}
          onChange={({ detail }) =>
            onChange({
              ...value,
              launchType: (detail.selectedOption.value || null) as EcsTask['launchType'],
            })
          }
        />
      </FormField>
      <FormField
        label="Subnets"
        description="For tasks that use the awsvpc network mode."
        constraintText="Separate the IDs with commas."
        errorText={errors.subnets}
      >
        <Input
          value={value.subnets}
          placeholder="subnet-11112222, subnet-33334444"
          onChange={({ detail }) => onChange({ ...value, subnets: detail.value })}
        />
      </FormField>
      <FormField
        label={
          <span>
            Security groups - <i>optional</i>
          </span>
        }
        constraintText="Separate the IDs with commas."
      >
        <Input
          value={value.securityGroups}
          placeholder="sg-11112222"
          onChange={({ detail }) => onChange({ ...value, securityGroups: detail.value })}
        />
      </FormField>
      <Checkbox
        checked={value.assignPublicIp}
        onChange={({ detail }) => onChange({ ...value, assignPublicIp: detail.checked })}
      >
        Auto-assign public IP
      </Checkbox>
    </SpaceBetween>
  );
}
