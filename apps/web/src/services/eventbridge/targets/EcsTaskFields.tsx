import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { EcsTask, EcsTaskDraft, EcsTaskErrors } from './ecs-task-model';

const LAUNCH_TYPE_OPTIONS: Array<{ value: EcsTask['launchType']; label: string }> = [
  { value: 'FARGATE', label: 'Fargate' },
  { value: 'EC2', label: 'EC2' },
];
const TASK_DEFINITION_PLACEHOLDER = 'arn:aws:ecs:us-east-1:000000000000:task-definition/my-task:1';

interface EcsTaskFieldsProps {
  value: EcsTaskDraft;
  errors: EcsTaskErrors;
  onChange: (value: EcsTaskDraft) => void;
}

/** What to run on the cluster that is the target of a rule or a schedule. */
export function EcsTaskFields({ value, errors, onChange }: EcsTaskFieldsProps) {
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
            LAUNCH_TYPE_OPTIONS.find((option) => option.value === value.launchType) ?? null
          }
          options={LAUNCH_TYPE_OPTIONS}
          onChange={({ detail }) =>
            onChange({
              ...value,
              launchType: detail.selectedOption.value as EcsTask['launchType'],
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
