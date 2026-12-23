import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';

import type { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import {
  CronField,
  RateField,
} from '../../eventbridge/schedule-expression/ScheduleExpressionFields';
import { useWorkloadForm } from '../clusters/use-workload-form';
import { NetworkingSection, TaskDefinitionFields } from '../clusters/WorkloadSections';
import { ConsoleRoleField } from '../ConsoleRoleField';
import { launchVolumeName, scheduleVolumeWarning } from '../launch-volume/launch-volume-model';
import {
  ALWAYS_LATEST,
  parseTaskDefinitionParam,
  taskDefinitionValue,
  type NetworkValues,
  type TaskDefinitionChoice,
} from '../clusters/workload-form-model';
import {
  TaskOverridesSection,
  toContainerOverrides,
  toOverrideDrafts,
  validateOverrides,
  type ContainerOverrideDraft,
} from '../tasks/TaskOverridesSection';
import {
  EVENTS_ROLE_NAME,
  hasScheduleErrors,
  MAX_TASK_COUNT,
  MIN_TASK_COUNT,
  toScheduleExpression,
  toScheduleValues,
  validateSchedule,
  type ScheduleValues,
} from './scheduled-task-model';
import type { ScheduledTask, ScheduledTaskInput } from './scheduled-tasks-types';

const EVENTS_PRINCIPAL = 'events.amazonaws.com';
const NAME_TAKEN_CODE = 'ResourceAlreadyExistsException';

interface ScheduledTaskFormProps {
  cluster: string;
  title: string;
  submitLabel: string;
  /** The scheduled task to edit; none to create one. */
  scheduledTask?: ScheduledTask;
  /** The networking the form starts with; none for the default VPC. */
  initialNetwork?: NetworkValues;
  error: ApiError | null;
  isSubmitting: boolean;
  /** The form element is for the focus, when the API refuses what a field holds. */
  onSubmit: (ruleName: string, input: ScheduledTaskInput, form: HTMLFormElement) => void;
  onCancel: () => void;
}

interface OverrideState {
  /** The "family:revision" the drafts belong to; another one starts from the saved overrides. */
  taskDefinition: string;
  drafts: ContainerOverrideDraft[];
}

/** A saved schedule without a revision runs the latest one, unlike a link, which leaves it open. */
function toSavedChoice(taskDefinition: string): TaskDefinitionChoice {
  const { family, revision } = parseTaskDefinitionParam(taskDefinition);
  return { family, revision: revision ?? ALWAYS_LATEST };
}

/** Create and edit a scheduled task, built without a capture. */
export function ScheduledTaskForm({
  cluster,
  title,
  submitLabel,
  scheduledTask,
  initialNetwork,
  error,
  isSubmitting,
  onSubmit,
  onCancel,
}: ScheduledTaskFormProps) {
  const [values, setValues] = useState<ScheduleValues>(() => toScheduleValues(scheduledTask));
  const workload = useWorkloadForm(cluster, {
    choice: scheduledTask && toSavedChoice(scheduledTask.taskDefinition),
    network: initialNetwork,
  });
  const [overrideState, setOverrideState] = useState<OverrideState | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [takenName, setTakenName] = useState<string | null>(null);

  const taskDefinitionKey = taskDefinitionValue(workload.choice) ?? '';
  const containerNames = (workload.taskDefinition?.containerDefinitions ?? [])
    .map((container) => container.name ?? '')
    .filter(Boolean);
  const overrideDrafts =
    overrideState?.taskDefinition === taskDefinitionKey
      ? overrideState.drafts
      : toOverrideDrafts(containerNames, scheduledTask?.containerOverrides);

  const isNameTaken = error?.code === NAME_TAKEN_CODE && values.ruleName.trim() === takenName;
  const errors = hasSubmitted ? validateSchedule(values) : {};
  const volumeName = launchVolumeName(workload.taskDefinition);
  const workloadErrors = workload.errors(hasSubmitted);
  const overrideErrors = hasSubmitted ? validateOverrides(overrideDrafts) : [];
  const ruleNameError = isNameTaken
    ? `A rule named ${takenName} already exists on the default event bus.`
    : errors.ruleName;

  function change(changes: Partial<ScheduleValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = event.currentTarget;
    setHasSubmitted(true);
    if (
      hasScheduleErrors(validateSchedule(values)) ||
      !workload.isValid() ||
      validateOverrides(overrideDrafts).some((messages) => messages.some(Boolean))
    ) {
      return;
    }
    const { taskDefinition, network } = workload.toInput();
    const ruleName = values.ruleName.trim();
    setTakenName(ruleName);
    const input = {
      description: values.description.trim() || undefined,
      scheduleExpression: toScheduleExpression(values),
      taskDefinition,
      taskCount: Number(values.taskCount),
      network,
      containerOverrides: toContainerOverrides(overrideDrafts),
      roleArn: values.roleArn ?? undefined,
    };
    onSubmit(ruleName, input, form);
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic={title} />}
            description="An Amazon EventBridge rule runs the tasks on AWS Fargate at the times you set."
          >
            {title}
          </Header>
        }
        actions={
          <FormActions submitLabel={submitLabel} isSubmitting={isSubmitting} onCancel={onCancel} />
        }
      >
        <SpaceBetween size="l">
          {scheduledTask && scheduledTask.otherTargetCount > 0 && (
            <Alert type="info">
              This rule has other targets too. They stay as they are; change them in Amazon
              EventBridge.
            </Alert>
          )}
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Schedule" />}>
                Schedule
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField
                label="Scheduled rule name"
                constraintText="Up to 64 letters, numbers, periods, hyphens and underscores."
                errorText={ruleNameError}
              >
                <Input
                  value={values.ruleName}
                  readOnly={scheduledTask !== undefined}
                  onChange={({ detail }) => change({ ruleName: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Scheduled rule description - <i>optional</i>
                  </>
                }
                errorText={errors.description}
              >
                <Input
                  ariaLabel="Scheduled rule description"
                  value={values.description}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
              <FormField label="Scheduled rule type">
                <RadioGroup
                  value={values.type}
                  items={[
                    { value: 'rate', label: 'Run at fixed interval' },
                    { value: 'cron', label: 'Cron expression', description: 'In UTC.' },
                  ]}
                  onChange={({ detail }) =>
                    change({ type: detail.value as ScheduleValues['type'] })
                  }
                />
              </FormField>
              {values.type === 'rate' ? (
                <RateField
                  rate={values.rate}
                  errorText={errors.rate}
                  onChange={(rate) => change({ rate })}
                />
              ) : (
                <CronField
                  cron={values.cron}
                  errorText={errors.cron}
                  onChange={(cron) => change({ cron })}
                />
              )}
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Target" />}>
                Target
              </Header>
            }
          >
            <SpaceBetween size="l">
              <TaskDefinitionFields
                choice={workload.choice}
                onChange={workload.setChoice}
                familyError={workloadErrors.family}
                canFollowLatest
              />
              {volumeName !== null && (
                <Alert type="warning">{scheduleVolumeWarning(volumeName)}</Alert>
              )}
              <FormField
                label="Number of tasks"
                description="The tasks each run starts."
                constraintText={`From ${MIN_TASK_COUNT} to ${MAX_TASK_COUNT} tasks.`}
                errorText={errors.taskCount}
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  value={values.taskCount}
                  onChange={({ detail }) => change({ taskCount: detail.value })}
                />
              </FormField>
              <ConsoleRoleField
                label="EventBridge IAM role for this target"
                description="EventBridge starts the tasks as this role."
                defaultRoleName={EVENTS_ROLE_NAME}
                servicePrincipal={EVENTS_PRINCIPAL}
                roleArn={values.roleArn}
                onChange={(roleArn) => change({ roleArn })}
              />
            </SpaceBetween>
          </Container>
          {workload.showsNetwork && (
            <NetworkingSection
              values={workload.network}
              onChange={workload.changeNetwork}
              subnetError={workloadErrors.subnets}
            />
          )}
          <TaskOverridesSection
            drafts={overrideDrafts}
            errors={overrideErrors}
            onChange={(drafts) => setOverrideState({ taskDefinition: taskDefinitionKey, drafts })}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}
