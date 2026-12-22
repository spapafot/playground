import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Grid, { type GridProps } from '@cloudscape-design/components/grid';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { DEFAULT_EXECUTION_ROLE_NAME } from '../task-definitions-api';
import { externalPaths } from '../external-paths';
import { roleNameOfArn } from '../task-definitions-format';
import type { RoleOption } from '../task-definitions-types';
import { errorAt, FormSection, hasErrorUnder, qualified } from './form-section';
import {
  CREATE_DEFAULT_ROLE,
  type FormErrors,
  type TaskDefinitionFormValues,
} from './task-definition-form-model';
import {
  cpuOptions,
  memoryAfterCpuChange,
  memoryOptions,
  OPERATING_SYSTEM_OPTIONS,
} from './task-size';

// Two selects side by side over two thirds of the width, as captured
const PAIR_GRID: GridProps.ElementDefinition[] = [
  { colspan: { default: 12, s: 4 } },
  { colspan: { default: 12, s: 4 } },
];
const ROLE_GRID: GridProps.ElementDefinition[] = [
  { colspan: { default: 9, s: 5 } },
  { colspan: { default: 3, s: 1 } },
  { colspan: { default: 12, s: 2 } },
];
const NO_ROLE_OPTION: SelectProps.Option = { value: '', label: '-' };

interface RoleLists {
  roles: RoleOption[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRefresh: () => void;
}

interface InfrastructureContainerProps {
  values: TaskDefinitionFormValues;
  /** The execution role the select shows (CREATE_DEFAULT_ROLE resolves to an existing role). */
  executionRole: string;
  errors: FormErrors;
  roleLists: RoleLists;
  onChange: (changes: Partial<TaskDefinitionFormValues>) => void;
}

/** A role ARN as an option; a role that no longer exists still shows by name. */
function roleOptions(roles: RoleOption[] | undefined, currentArn: string): SelectProps.Option[] {
  const options = (roles ?? []).map((role) => ({ value: role.arn, label: role.roleName }));
  if (
    currentArn &&
    currentArn !== CREATE_DEFAULT_ROLE &&
    !options.some((option) => option.value === currentArn)
  ) {
    options.push({ value: currentArn, label: roleNameOfArn(currentArn) });
  }
  return options;
}

function selectedOf(options: SelectProps.Option[], value: string): SelectProps.Option | null {
  return options.find((option) => option.value === value) ?? null;
}

function RoleSelectRow({
  label,
  options,
  value,
  roleLists,
  onChange,
}: {
  label: string;
  options: SelectProps.Option[];
  value: string;
  roleLists: RoleLists;
  onChange: (value: string) => void;
}) {
  return (
    <Grid gridDefinition={ROLE_GRID}>
      <Select
        ariaLabel={label}
        selectedOption={selectedOf(options, value)}
        options={options}
        statusType={roleLists.isLoading ? 'loading' : roleLists.isError ? 'error' : 'finished'}
        loadingText="Loading roles"
        errorText="The roles could not be loaded."
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
      <Button
        iconName="refresh"
        ariaLabel={`Refresh ${label.toLowerCase()} list`}
        formAction="none"
        onClick={roleLists.onRefresh}
      />
      <Button href={externalPaths.iamCreateRole} target="_blank" formAction="none">
        Create new role
      </Button>
    </Grid>
  );
}

export function InfrastructureContainer({
  values,
  executionRole,
  errors,
  roleLists,
  onChange,
}: InfrastructureContainerProps) {
  const cpuChoices = cpuOptions(values.cpu);
  const memoryChoices = memoryOptions(values.cpu, values.memory);
  const taskRoleOptions = [NO_ROLE_OPTION, ...roleOptions(roleLists.roles, values.taskRoleArn)];
  const hasDefaultRole = (roleLists.roles ?? []).some(
    (role) => role.roleName === DEFAULT_EXECUTION_ROLE_NAME,
  );
  const executionRoleOptions = [
    ...(hasDefaultRole ? [] : [{ value: CREATE_DEFAULT_ROLE, label: 'Create default role' }]),
    NO_ROLE_OPTION,
    ...roleOptions(roleLists.roles, executionRole),
  ];

  return (
    <FormSection
      variant="container"
      header="Infrastructure requirements"
      info={<InfoLink topic="Infrastructure requirements" />}
      description="Specify the infrastructure requirements for the task definition."
      defaultExpanded
      hasError={hasErrorUnder(errors, 'executionRole')}
    >
      <SpaceBetween size="l">
        <FormField
          label="Launch type"
          info={<InfoLink topic="Launch type" />}
          description="Selection of the launch type will change task definition parameters."
        >
          <Checkbox checked readOnly description="Serverless compute for containers.">
            AWS Fargate
          </Checkbox>
        </FormField>
        <FormField
          label="OS, Architecture, Network mode"
          description="Network mode is used for tasks and is dependent on the compute type selected."
          stretch
        >
          <Grid gridDefinition={PAIR_GRID}>
            <FormField
              label="Operating system/Architecture"
              info={<InfoLink topic="Operating system" />}
            >
              <Select
                selectedOption={selectedOf([...OPERATING_SYSTEM_OPTIONS], values.operatingSystem)}
                options={[...OPERATING_SYSTEM_OPTIONS]}
                onChange={({ detail }) =>
                  onChange({
                    operatingSystem: detail.selectedOption.value ?? values.operatingSystem,
                  })
                }
              />
            </FormField>
            <FormField label="Network mode" info={<InfoLink topic="Network mode" />}>
              <Select
                onChange={() => undefined}
                disabled
                selectedOption={{ value: 'awsvpc', label: 'awsvpc' }}
                options={[{ value: 'awsvpc', label: 'awsvpc' }]}
              />
            </FormField>
          </Grid>
        </FormField>
        <FormField
          label="Task size"
          info={<InfoLink topic="Task size" />}
          description="Specify the amount of CPU and memory to reserve for your task."
          stretch
        >
          <Grid gridDefinition={PAIR_GRID}>
            <FormField label="CPU">
              <Select
                selectedOption={selectedOf(cpuChoices, values.cpu)}
                options={cpuChoices}
                onChange={({ detail }) => {
                  const cpu = detail.selectedOption.value ?? values.cpu;
                  onChange({ cpu, memory: memoryAfterCpuChange(cpu, values.memory) });
                }}
              />
            </FormField>
            <FormField label="Memory">
              <Select
                selectedOption={selectedOf(memoryChoices, values.memory)}
                options={memoryChoices}
                onChange={({ detail }) =>
                  onChange({ memory: detail.selectedOption.value ?? values.memory })
                }
              />
            </FormField>
          </Grid>
        </FormField>
        <FormSection
          header={qualified('Task roles', 'conditional')}
          defaultExpanded
          hasError={hasErrorUnder(errors, 'executionRole')}
        >
          <SpaceBetween size="l">
            <FormField
              label="Task role"
              info={<InfoLink topic="Task role" />}
              description="A task IAM role allows containers in the task to make API requests to AWS services."
              stretch
            >
              <RoleSelectRow
                label="Task role"
                options={taskRoleOptions}
                value={values.taskRoleArn}
                roleLists={roleLists}
                onChange={(taskRoleArn) => onChange({ taskRoleArn })}
              />
            </FormField>
            <FormField
              label="Task execution role"
              info={<InfoLink topic="Task execution role" />}
              description="A task execution IAM role is used by the container agent to make AWS API requests on your behalf. If you don't already have a task execution IAM role created, we can create one for you."
              errorText={errorAt(errors, 'executionRole')}
              stretch
            >
              <RoleSelectRow
                label="Task execution role"
                options={executionRoleOptions}
                value={executionRole}
                roleLists={roleLists}
                onChange={(role) => onChange({ executionRole: role })}
              />
            </FormField>
          </SpaceBetween>
        </FormSection>
        <FormSection header={qualified('Task placement', 'optional')}>
          <Alert type="info">
            Task placement constraints are not supported for AWS Fargate launch type.
          </Alert>
        </FormSection>
        <FormSection header={qualified('Fault injection', 'optional')}>
          <FormField label="Fault injection">
            <Checkbox
              checked={values.faultInjection}
              onChange={({ detail }) => onChange({ faultInjection: detail.checked })}
            >
              Enable fault injection
            </Checkbox>
          </FormField>
        </FormSection>
      </SpaceBetween>
    </FormSection>
  );
}
